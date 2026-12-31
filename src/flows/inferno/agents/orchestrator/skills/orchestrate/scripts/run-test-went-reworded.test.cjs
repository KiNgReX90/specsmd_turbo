'use strict';

// A step in other words beside a test put back under a skip that says the same names (run-test-went.cjs, run-test-often.cjs): the
// test that did it calls that name as often as it did, so nothing went under the skip. Where it calls it less, something did.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, asked, offOver } = require('./run-test-changes-fixture.cjs');

const HELP = 'web/helpers.js';
const LAND = 'web/land.js';
const MARKS = 'web/marks.test.js';
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const sells = (...rows) => over("test('sells', ()", ...rows);
const two = (...rows) => over("test('sells two', ()", ...rows);
const ships = (...rows) => over("test('ships', ()", 'ships(1);', ...rows);
const back = (...rows) => over("test.skip('the Dutch list', ()", 'settle();', ...rows);
const PLAIN = "test('plain', () => { plain(); });";
const LATER = "test('later', () => { later(); });";
const HAND = "test.skip('the Dutch list', () => { read(); });";
const STEPS = ['opens(shop);', 'sells(one);', 'waits(1);'];
/** Its steps with another last one, so that the test is gone by its steps as well. */
const NEXT = [...STEPS.slice(0, 2), 'waits(2);'];
const MAIN = [PLAIN, HAND];
const needs = "const { dutch } = require('./helpers');";
const helper = (...rows) => ['function dutch() {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { dutch };'];
const off = (one) => offOver({ main: MAIN, ...one });

/** The test that is renamed did `was` beside its steps and does `now`, and what is put back does `under`. */
const renamed = (was, now, under) => ({ start: [...sells(...STEPS, ...was), PLAIN], now: [...two(...STEPS, ...now), PLAIN, ...back(...under)] });
/** The same of a test that keeps its title, beside the one that is renamed. */
const kept = (was, now, under, more = []) => ({ start: [...more, ...sells(...STEPS), ...ships(...was), PLAIN], now: [...more, ...two(...NEXT), ...ships(...now), PLAIN, ...back(...under)] });
/** The same of a helper that the renamed test calls. */
const helped = (was, now, under) => ({ start: { [JS]: [needs, ...sells(...STEPS, 'dutch();'), PLAIN], [HELP]: helper(...was) }, now: { [JS]: [needs, ...two(...NEXT, 'dutch();'), PLAIN, ...back(...under)], [HELP]: helper(...now) } });
const both = (what, ...one) => [[`${what}, by the renamed test`, renamed(...one)], [`${what}, by a test that keeps its title`, kept(...one)], [`${what}, by a helper`, helped(...one)]];
/** Another item took a test with `rows` out of another file, where the tests `beside` it, or in this one, stay. */
const taken = (rows, under, ...beside) => {
  const marks = over("test('a mark stands', ()", ...rows);
  const rest = beside.flatMap((step, at) => over(`test('beside ${at}', ()`, step, `counts(${at});`));
  return { main: { [JS]: MAIN, [MARKS]: [...marks, ...rest] }, start: { [JS]: [PLAIN], [MARKS]: [...marks, ...rest] }, since: [[{ [JS]: [PLAIN], [MARKS]: rest }, 'Item: b', 'Item: c']], now: { [JS]: [PLAIN, ...back(...under)], [MARKS]: [...rest, LATER] } };
};

/** What `one` says, with the files of each state since the item's start as `put` leaves them. */
const always = (one, put) => ({ ...one, start: put(one.start), since: one.since.map(([files, ...said]) => [put(files), ...said]), now: put(one.now) });
/** The same with a helper that the item leaves as `now` and that the test put back calls. */
const takenOver = (was, now, rows, ...others) => {
  const one = taken(rows, ['dutch();'], ...others);
  const [then, since] = [{ ...one.start, [HELP]: helper(...was) }, one.since.map(([files, ...said]) => [{ ...files, [HELP]: helper(...was) }, ...said])];
  return { ...one, start: then, since, now: { ...one.now, [JS]: [needs, ...one.now[JS]], [HELP]: helper(...now) } };
};
const each = (list, ...rows) => [`for (const each of ${list}) {`, ...rows.map((row) => `  ${row}`), '}'];
/** The renamed test beside one that does `was` and `now`, and calls a helper so, which did `then` and does `since`. The test put back does `under`. */
const beside = (was, now, then, since, under = 'dutch();') => ({ start: { [JS]: [needs, ...sells(...STEPS), ...ships(...was), PLAIN], [HELP]: then }, now: { [JS]: [needs, ...two(...NEXT), ...ships(...now), PLAIN, ...back(under)], [HELP]: since } });
/** The same where that calls it in a loop alone, over `list` now. */
const looped = (list, land) => beside(each('[1, 2]', 'dutch(each);'), each(list, 'dutch(each, desk);'), helper('lands(1);'), helper(`lands(${land});`));
/** The same where the renamed test calls it, in `list` alone. */
const listed = (list) => {
  const [then, now] = [sells(...STEPS, 'counts(1);', 'rows.some((row) => dutch(row, 1));'), two(...NEXT, 'counts(1);', `${list}.some((row) => dutch(row, 2));`)];
  return { start: { [JS]: [needs, ...then, PLAIN], [HELP]: helper('lands(1);') }, now: { [JS]: [needs, ...now, PLAIN, ...back('dutch();')], [HELP]: helper('lands(1);') } };
};
/** The same where the helper calls another so. */
const inTurn = (list) => {
  const turns = (lands, land) => [`const pins = (one) => { lands(one, ${land}); };`, ...helper(...each(lands, `pins(each, ${land});`))];
  return beside(['dutch();'], ['dutch();'], turns('[1, 2]', 1), turns(list, 2));
};
/** The same of one helper that is given `then` and `since`, and does `does`. */
const headed = (then, since, under, does = 'pins(one);') => beside(['dutch();'], ['dutch();'], ...[then, since].map((given) => [`function dutch(${given}) {`, `  ${does}`, '}', 'module.exports = { dutch };']), under);
/** The same of one whose file holds `then` and `since`, which it asks for in `does`. */
const asks = (then, since, does) => beside(['dutch();'], ['dutch();'], ...[then, since].map((row) => [row, ...helper(does)]));
/** The same where all of that stands in the file of the tests. */
const asksHere = (then, since, does) => {
  const [start, now] = [asks(then, since, does)].flatMap((one) => [one.start, one.now]);
  const [was, is] = [start, now].map((files) => [...files[HELP].slice(0, -1), ...files[JS].slice(1)]);
  return { start: was, now: is };
};
/** The renamed test asks for that itself, in `does`, where the file it takes it of holds `then` and `since`, or its own does. */
const asksIt = (then, since, does, own = false) => {
  const [head, file] = ["const { ON } = require('./helpers');", (row) => [row, 'module.exports = { ON };']];
  const state = (row, rows, ...under) => ({ [JS]: [own ? row : head, ...rows, PLAIN, ...under], ...(own ? {} : { [HELP]: file(row) }) });
  return { start: state(then, sells(...STEPS, does)), now: state(since, two(...NEXT, does), ...back('pins(4);')) };
};
/** The renamed test beside one that calls a function of its file, which calls another so, `then` and `since`. */
const inFile = (then, since, ...others) => ({ start: ['const pins = (one) => { lands(one, 1); };', `const later = () => { ${then} };`, ...sells(...STEPS), ...ships('later();'), ...others, PLAIN], now: ['const pins = (one) => { lands(one, 2); };', `const later = () => { ${since} };`, ...two(...NEXT), ...ships('later();'), ...others, PLAIN, ...back('lands(3);')] });
/** The renamed test beside one that calls something on what a helper's file gives, which that file does `more` with now. */
const onDesk = (...more) => {
  const [head, file] = ["const { desk } = require('./helpers');", ['const desk = opens(1);', 'module.exports = { desk };']];
  return { start: { [JS]: [head, ...sells(...STEPS), ...ships('desk.clicks(shop);'), PLAIN], [HELP]: file }, now: { [JS]: [head, ...two(...NEXT), ...ships('desk.clicks(one);'), PLAIN, ...back('desk.clicks(till);')], [HELP]: [...file, ...more] } };
};
/** The renamed test beside one that calls something of the file it takes `then`, and of `since` now, which gives another function or, for `same`, that one. */
const elsewhere = (then, since, call = 'clicks', same = false) => {
  const gives = (does) => [`const clicks = (land) => { ${does} };`, 'const stub = { clicks };', 'module.exports = { clicks, stub };'];
  const [files, takes] = [{ [HELP]: gives('lands(land);'), [LAND]: gives(same ? 'lands(land);' : '') }, (spec, name) => `const { ${name} } = require('./${spec}');`];
  return { start: { ...files, [JS]: [takes(then, 'clicks'), ...sells(...STEPS), ...ships('clicks(shop);'), PLAIN] }, now: { ...files, [JS]: [...(call === 'clicks' ? [] : [takes(then, 'clicks')]), takes(since, call.split('.')[0]), ...two(...NEXT), ...ships(`${call}(desk);`), PLAIN, ...back('clicks(till);')] } };
};
const NEW = 'web/later.test.js';
/** The renamed test beside one of a file that `came` tells came since the start, by a fold or by another item, and calls a helper in a loop alone, over `list` now. */
const brought = (came, list) => {
  const later = (lands) => [needs, ...over("test('later', ()", ...each(lands, 'dutch(each);'))];
  const start = { [JS]: [...sells(...STEPS), PLAIN], [HELP]: helper('pins(1);') };
  const now = { [JS]: [needs, ...two(...NEXT), PLAIN, ...back('dutch();')], [HELP]: start[HELP], [NEW]: later(list) };
  return { start, now, ...(came === 'fold' ? { main2: { [JS]: MAIN, [HELP]: start[HELP], [NEW]: later('[1, 2]') } } : { since: [[{ ...start, [NEW]: later('[1, 2]') }, 'Item: b']] }) };
};
/** Another item took out the one test of its file that calls a helper, which so many tests of another file call as well. */
const lone = (many) => {
  const drives = Array.from({ length: many }, (_, at) => over(`test('drives ${at}', ()`, `dutch(${at});`)).flat();
  const one = takenOver(['pins(1);'], ['pins(1);'], ['dutch(9);'], 'counts(5);');
  return always(one, (files) => ({ ...files, [MARKS]: [needs, ...files[MARKS]], [JS]: [needs, ...drives, ...files[JS].filter((row) => row !== needs)] }));
};
/** The renamed test calls what a helper gives, behind `between`: the file of that helper held `was` and holds `is`. */
const onIt = (was, is, ...between) => {
  const steps = (what) => [...STEPS, `const { clicks } = dutch(${what});`, ...between, `clicks(${what});`];
  return { start: { [JS]: [needs, ...sells(...steps(1)), PLAIN], [HELP]: was }, now: { [JS]: [needs, ...two(...steps(2)), PLAIN, ...back('clicks(till);')], [HELP]: is } };
};
const LANDS = helper('return lands(1);');
/** The same that is given something. */
const TAKES = LANDS.map((row) => row.replace('dutch()', 'dutch(one)'));
/** The same where the helper takes what it calls of a third file, by `from` or `to`, which held `was` and holds `is`. */
const inThird = (was, is, from = './land', to = from) => {
  const files = (spec, land) => [`const { lands } = require('${spec}');`, ...helper(`return lands(${land});`)];
  const { start, now } = onIt(files(from, 1), files(to, 2));
  return { start: { ...start, [LAND]: was }, now: { ...now, [LAND]: is } };
};
const land = (...rows) => ['const lands = (one) => {', ...rows.map((row) => `  ${row}`), '};', 'module.exports = { lands };'];
/** The renamed test beside one that calls a helper, which says a value of its file by `then` and `since`, and that value is another now. */
const valued = (then, since) => {
  const file = (land, value) => [`const LANDS = { one: lists(${land}) };`, ...helper(`pins(${value});`)];
  return beside(['dutch();'], ['dutch();'], file(1, then), file(2, since));
};
/** Another item took out the one test that calls a helper which does `does`, and this one takes that helper out beside `rows`, all of its file it leaves. The test put back does `under`. */
const alone = (does, rows, needed, ...under) => {
  const one = taken(['dutch(9);'], under, 'counts(5);');
  const put = (files, held) => ({ ...files, [MARKS]: [needs, ...files[MARKS]], [JS]: [needed, ...files[JS]], [HELP]: held });
  const all = [...rows, ...helper(...does)];
  return { ...one, start: put(one.start, all), since: one.since.map(([files, ...said]) => [put(files, all), ...said]), now: put(one.now, rows) };
};
const OTHER = "const { later } = require('./helpers');";
const more = (one, file, ...rows) => ({ ...one, now: { ...one.now, [file]: [...one.now[file], ...rows] } });
/** Another item brought a test since that does what one does which stays, and this one takes it out. */
const twice = () => {
  const [one, stays] = [over("test('a mark stands', ()", 'clicks(1);', 'counts(1);'), over("test('one', ()", 'clicks(1);')];
  const start = [...sells(...STEPS), ...stays, PLAIN];
  return { start, since: [[[...start, ...one], 'Item: b']], now: [...two(...NEXT), ...stays, PLAIN, ...back('clicks(1);')] };
};
/** Another item left `since` of what stood by `then`, in the file of the renamed test or in that of a helper it calls, and this one puts `then` back. */
const undone = (then, since, file = JS) => {
  const start = { [JS]: [needs, ...sells(...STEPS), ...ships('dutch();'), PLAIN, ...(file === JS ? then : [])], [HELP]: file === HELP ? then : LANDS };
  // A commit counts for the test files it changed.
  const changed = file === HELP ? { [JS]: [...start[JS], '// one more'], [HELP]: since } : { ...start, [JS]: [...start[JS].slice(0, -then.length), ...since] };
  return { start, since: [[changed, 'Item: b']], now: { ...start, [JS]: [needs, ...two(...NEXT), ...start[JS].slice(1 + sells(...STEPS).length), ...back('clicks(1);')] } };
};
/** Another item brought a test since, and this one takes it out. */
const cameSince = () => { const one = kept(['clicks(1);'], ['clicks(1);'], ['clicks(till);'], over("test('counts', ()", 'clicks(3);')); return { ...one, since: [[{ [JS]: [...one.start, ...over("test('a mark stands', ()", 'clicks(2);')] }, 'Item: b']] }; };

/** Five checks of the test that is renamed, each with the value it looks for. */
const CHECKS = [['total(desk)', 42], ['size(desk)', 6], ["name(desk)", "'the desk'"], ['land(desk, 1)', "'the land'"], ['pays(desk)', '/a till/']];
const checks = (some, look) => some.map(([one, value]) => `expect(${one}).${look(value)};`);
/** That test looks at `some` of them for any value now, and the test put back hands what it did to `by`, which looks for that. `more` are other tests of its file, and `funcs` what that holds beside them. */
const handed = (some, { funcs = some.map(([, value], at) => `const dutch${at} = (sum) => { expect(sum).toBe(${value}); };`), under = some.map(([one], at) => `dutch${at}(${one});`), more = [] } = {}) => ({
  start: [...sells(...STEPS, ...checks(CHECKS, (value) => `toBe(${value})`)), PLAIN],
  now: [...funcs, ...two(...STEPS, ...checks(CHECKS.filter((one) => !some.includes(one)), (value) => `toBe(${value})`), ...checks(some, () => 'toBeDefined()')), PLAIN, ...more, ...back(...under)],
});
const ONE = CHECKS.slice(0, 1);
/** The renamed test beside a helper that looks for 42. */
const sums = (...one) => { const { start, now } = renamed(...one); return { start, now: ['const dutch = (sum) => { expect(sum).toBe(42); };', ...now] }; };
const DRIVE = 'const desk = opens(shop);';

/** The renamed test beside a helper that says 42 for it, `lands`, and one that says it for the test put back. `more` are tests of now, and `also` those of before as well. */
const moved = (was, is, { lands = 'const lands = (sum) => { expect(sum).toBe(42); };', more = [], also = [] } = {}) => {
  const { start, now } = sums(was, is, ['dutch(total(desk));']);
  return { start: [lands, ...also, ...start], now: [lands, ...also, ...more, ...now] };
};

const REWORDED = [
  ['a title the base had all along', { main: [...two(...STEPS), ...MAIN], start: [...sells(...STEPS), PLAIN], now: [...two(...STEPS), PLAIN, ...back()] }],
  ['a title the base had all along, with a fold since that brings another', { main: [...two(...STEPS), ...MAIN], main2: [...two(...STEPS), ...MAIN, LATER], start: [...sells(...STEPS), PLAIN], now: [...two(...STEPS), PLAIN, LATER, ...back()] }],
  ...both('a call with another value', ['clicks(shop);'], ['clicks(desk);'], ['clicks(till);']),
  ...both('a call the test put back does not make', ['clicks(shop);'], ['clicks(desk);'], []),
  ...both('two calls by one name', ['clicks(shop);', 'clicks(one);'], ['clicks(desk);', 'clicks(two);'], ['clicks(till);']),
  ...both('one of two calls by one name', ['clicks(shop);', 'clicks(one);'], ['clicks(shop);', 'clicks(two);'], ['clicks(till);']),
  ...both('a call that is looked at', ["expect(reads(desk, 'title')).toBe('Shop');"], ["expect(reads(desk, 'name')).toBe('The shop');"], ["expect(reads(desk, 'answer')).toBe('Yes');"]),
  ...both('a call with a template', ['clicks(`${land} shop`);'], ['clicks(`${land} desk`);'], ['clicks(`the shop`);']),
  ...both('a call in a loop that stays as it was', ['for (const each of [1, 2]) {', '  clicks(each);', '}'], ['for (const each of [1, 2]) {', '  clicks(each, desk);', '}'], ['clicks(till);']),
  ...both('a call behind the same words of a list', ["expect(rows.some((row) => row.includes('one'))).toBe(true);"], ["expect(rows.some((row) => row.includes('two'))).toBe(true);"], ["lands.includes('three');"]),
  ...both('a look at a value', ['expect(desk.total).toBe(5);'], ['expect(desk.total).toBe(6);'], ['expect(desk.total).toBe(7);']),
  ['a call of a function that another one hands on behind a condition as it did', ((held) => ({ start: [...held, ...sells(...STEPS, 'dutch();'), ...ships('later();'), PLAIN], now: [...held, ...two(...STEPS), ...ships('later();'), PLAIN, ...back('pins(5);')] }))(['const dutch = () => { pins(5); };', 'const later = () => { if (till) runs(dutch); };'])],
  ['a check that went to a helper with its value, where another says that value', moved(['expect(total(desk)).toBe(42);'], ['lands(total(desk));'])],
  ['a check that went to a helper with its value, by a name', moved(['expect(total(desk)).toBe(42);'], ['const cents = total(desk);', 'lands(cents);'])],
  ['a check that went to a helper in one line', moved(['expect(total(desk)).toBe(42);'], ['lands(total(desk));'], { lands: 'const lands = (sum) => expect(sum).toBe(42);' })],
  ['a check that went to a helper in another test, which is new', moved(['counts(desk);', 'expect(total(desk)).toBe(42);'], ['counts(desk);'], { more: over("test('answers', ()", 'lands(total(desk));') })],
  ['a check beside a helper that said it as well', moved(['lands(total(desk));', 'expect(total(desk)).toBe(42);'], ['lands(total(desk));'])],
  ['a check whose name a template says, which a template says still', renamed(['pays(`${ideal}`);'], ['pays(`${ideal} now`);'], ['pays(ideal);'])],
  ['a call of what a helper gives that says it in other words', onIt(LANDS, helper('lands(3);', 'return lands(2);'))],
  ['one of two calls behind a condition, which a running test makes behind it still', kept(['if (till) {', '  clicks(shop);', '  clicks(one);', '}'], ['if (till) {', '  clicks(desk);', '}'], [])],
  ['a call by the words of the head of its function', { start: { [JS]: [needs, ...sells(...STEPS), ...ships('dutch(one);'), PLAIN], [HELP]: TAKES }, now: { [JS]: [needs, ...two(...NEXT), ...ships('dutch(desk);'), PLAIN, ...back('dutch(3);')], [HELP]: TAKES } }],
  ...both('a call whose failure is caught as it was', ['clicks(shop).catch(later);'], ['clicks(desk).catch(later);'], ['clicks(till);']),
  ['a call of what the file gives another value', { start: ['const clicks = lands(1);', ...sells(...STEPS), ...ships('clicks(shop);'), PLAIN], now: ['const clicks = lands(2);', ...two(...NEXT), ...ships('clicks(desk);'), PLAIN, ...back('clicks(till);')] }],
  ['a call in a helper of what a call gives there, which is given another value', helped(['const found = lands(1);', 'found(5);'], ['const found = lands(2);', 'found(5);'], ['lands(3);'])],
  ['a test behind a condition on a helper that is the same, in a file that is not', ((held) => ({ start: { [JS]: [needs, ...sells(...STEPS), ...held, PLAIN], [HELP]: LANDS }, now: { [JS]: [needs, ...two(...NEXT), ...held, PLAIN, ...back('clicks(1);')], [HELP]: ['const later = 1;', ...LANDS] } }))(['if (dutch()) {', ...ships('clicks(1);'), '}'])],
  ['a call that the test put back makes as well, of what a call gives that is given another value', renamed(['const { clicks } = lands(1);', 'clicks(one);'], ['const { clicks } = lands(2);', 'clicks(one);'], ['clicks(one);'])],
  ['a call that went to a test of another file, of what a call gives that is given another value', ((marks) => ({ start: { [JS]: [...sells(...STEPS, 'const { clicks } = lands(1);', 'clicks(one);'), PLAIN], [MARKS]: marks() }, now: { [JS]: [...two(...STEPS), PLAIN, ...back()], [MARKS]: marks('const { clicks } = lands(2);', 'clicks(one);') } }))((...rows) => over("test('a mark stands', ()", 'counts(1);', ...rows))],
  ['a call of a test that is in a group now', { start: [...sells(...STEPS), ...ships('clicks(shop);'), PLAIN], now: [...two(...NEXT), ...over("describe('desk', ()", ...ships('clicks(desk);')), PLAIN, ...back('clicks(till);')] }],
  ['a call that is put nowhere, by the list of what another file hands on', ((file) => ({ start: { [JS]: [needs, ...sells(...STEPS), ...ships('clicks(1);'), PLAIN], [HELP]: file }, now: { [JS]: [needs, ...two(...NEXT), ...ships('counts(1);'), PLAIN, ...back('dutch();')], [HELP]: file } }))([...helper('settle();').slice(0, -1), 'module.exports = { dutch, clicks };'])],
  ['a look a test another item took out had, at what a helper says as it did', takenOver(['counts(desk.total);'], ['counts(desk.total);'], ['expect(desk.total).toBe(5);', 'clicks(1);'], 'clicks(2);', 'clicks(3);')],
  ['a call of a helper that says one itself in other words', beside(['dutch(1);'], ['dutch(2);'], helper('lands(1);'), helper('lands(2);'))],
  ['a call beside one on what another file gives', { start: [...sells(...STEPS), ...ships('clicks(shop);'), PLAIN], now: ["const { stub } = require('./land');", ...two(...NEXT), ...ships('clicks(desk);', 'stub.pins(1);'), PLAIN, ...back('clicks(till);')] }],
  ['a call of what another file gives now as it was', elsewhere('helpers', 'land', 'clicks', true)],
  ['a call on what another file gives, which does something more', onDesk('settles(1);')],
  ['a call of what a file that this one does not take gives something now', (() => { const one = kept(['clicks(shop);'], ['clicks(desk);'], ['clicks(till);']); return { ...one, now: { [JS]: one.now, [HELP]: ['const clicks = later(1);'] } }; })()],
  ['what a helper is given by itself, by another value now', headed('one = 1', 'one = 2')],
  ['a condition of a helper on a value that is the same', asks('const ON = lands(1);', 'const ON = lands(1);', 'if (ON) pins(1);')],
  ['a condition of a helper on what its file gives nothing', asks('lands(1);', 'settles(1);', 'if (till) pins(1);')],
  ['a condition on what a helper is given by itself as it was, beside one more', headed('on = true', 'on = true, two', 'dutch();', 'if (on) pins(1);')],
  ['a call of a helper that is handed a value, which is another now', asks('const ON = 1;', 'const ON = 2;', 'pins(ON, lands(3));')],
  ['a call of a helper behind a condition that is handed a value, which is another now', asks('const ON = 1;', 'const ON = 2;', 'if (till) pins(ON);')],
  ['a call of a helper beside a condition on a value that is another now', asks('const ON = 1;', 'const ON = 2;', 'pins(ON || 3);')],
  ['what a helper is given with a value of its own, beside one more', headed('one = 1', 'one = 1, two')],
  ['a call of what a helper gives, with a text that says skip', onIt(LANDS, helper("lands('skip (it)');", 'return lands(2);'))],
  ['a call of what a helper gives, which the language makes a text of', onIt(LANDS, helper('return lands(String(2));'))],
  ['a call of what a helper gives, by a function of its file more', onIt(LANDS, ['const later = (one) => one;', ...helper('return lands(later(2));')])],
  ['a call of what a helper gives, by a function of another file more', onIt(LANDS, ["const { later } = require('./till');", ...helper('return lands(later(2));')])],
  ['a call of what a helper gives, which takes something now', onIt(LANDS, TAKES)],
  ['a call of what a helper gives, by one of a third file that says it in other words', inThird(land('return pins(one, 1);'), land('return pins(one, 2);'))],
  ['a call of what a helper gives, by one of a third file that is given more', inThird(land('return pins(one);'), ['const lands = (two, one) => {', ...land('return pins(one);').slice(1)])],
  ['a call of what a helper gives whose file hands on more', onIt(LANDS, [...LANDS.slice(0, -1), 'const later = 1;', 'module.exports = { dutch, later };'])],
  ['a call with another value, where a helper calls it with one that may change', beside(['pins(1);'], ['pins(2);'], ...Array(2).fill(['let total = 1;', ...helper('pins(total);')]))],
  ['what a value of a helper calls, which that says beside a condition now', valued('LANDS.one', 'LANDS.one || 2')],
  ['what a value of a helper calls, which that says behind a condition as it did', valued('till || LANDS.one', 'till || LANDS.one')],
  ['a call of a helper in a loop alone, where both say it in other words', looped('[1, 2]', 2)],
  ['a call of a helper in a list alone, by the renamed test in other words', listed('rows')],
  ['a call of a helper by another in a loop alone, where both say it in other words', inTurn('[1, 2]')],
  ['a call of a helper in a loop alone, of a file that a fold brought', brought('fold', '[1, 2]')],
  ['a call of a helper in a loop alone, of a file that another item brought', brought('item', '[1, 2]')],
  ['a test another item took out, by the head of a loop', taken([...each('[1, 2]', 'clicks(each);'), 'pins(2);'], each('[1, 2]', 'settle(1);'), 'for (const each of [1, 2, 3]) clicks(each);', 'for (const each of [3]) clicks(each);')],
  ['a test another item took out, by a call that a helper says in other words', takenOver(['pins(1);'], ['pins(3);'], ['clicks(1);', 'pins(2);'], 'clicks(2);', 'clicks(3);')],
  ['a test another item took out, by a helper that other tests call as well', lone(2)],
  ['a test another item took out, by a call that a helper makes as it did', takenOver(['pins(1);'], ['pins(1);'], ['clicks(1);', 'pins(2);'], 'clicks(2);', 'clicks(3);')],
  ['a test another item took out, by a call of its helper that another makes as it did', alone(['pins(1);'], ['const later = () => { pins(5); };', 'module.exports = { later };'], OTHER, 'later();')],
  ['a test another item took out, by a call that a function of the file makes as it did', always(taken(['clicks(1);', 'pins(2);'], ['later();'], 'clicks(2);', 'clicks(3);'), (files) => ({ ...files, [JS]: ['const later = () => { pins(5); };', ...files[JS]] }))],
  ['a test another item took out, by what the tests beside it call as well', taken(['clicks(1);', 'pins(2);'], ['clicks(till);'], 'clicks(2);', 'clicks(3);')],
  ['a check whose value a helper says that another test calls as well', handed(ONE, { more: over("test('counts', ()", 'dutch0(count(desk));') })],
  ['a check whose value a helper says that a helper of another test calls', handed(ONE, { funcs: ['const dutch0 = (sum) => { expect(sum).toBe(42); };', 'const counts = () => { dutch0(count(desk)); };'], more: over("test('counts', ()", 'counts();') })],
  ['a check whose value a helper says that is given something else', handed(ONE, { under: ['dutch0(count(desk));'] })],
  ['a check whose value a helper says in what is looked at', handed(ONE, { funcs: ['const shows = (one) => { settles(one, 42); };'], under: ['expect(shows(land)).toBe(7);'] })],
  ['a check whose value a helper does not say', handed(ONE, { funcs: ['const dutch0 = (sum) => { expect(sum).toBe(41); };'] })],
  ['a check whose value a helper says of what every test drives', sums([DRIVE, 'expect(total(desk)).toBe(42);'], [DRIVE, 'expect(total(desk)).toBe(43);'], [DRIVE, 'dutch(desk);'])],
  ['a check of a field whose value a helper says of what every test drives', sums([DRIVE, 'expect(desk.total).toBe(42);'], [DRIVE, 'expect(desk.total).toBe(43);'], ['const page = opens(shop);', 'dutch(page);'])],
  ['a check whose look alone a helper says', sums(['expect(total(desk)).toBe(count);'], ['expect(total(desk)).toEqual(count);'], ['dutch(total(desk));'])],
  ['a check whose value a helper says that is called beside that', handed(ONE, { under: ['counts(total(desk), dutch0(land));'] })],
  ['a check of a field whose value a helper says that is called beside that', sums(['expect(desk.total).toBe(42);'], ['expect(desk.total).toBe(43);'], ['counts(desk.total, dutch(desk));'])],
  ['a check of what a call gave, whose value a helper says of what every test drives', sums([DRIVE, 'const cents = total(desk);', 'expect(cents).toBe(42);'], [DRIVE, 'const cents = total(desk);', 'expect(cents).toBe(43);'], ['const page = opens(shop);', 'dutch(page);'])],
  ['a check whose value a helper says that a hook of the tests calls', ((one) => Object.fromEntries(Object.entries(one).map(([state, rows]) => [state, ['const dutch = (sum) => { expect(sum).toBe(42); };', 'beforeEach(() => { dutch(count(desk)); });', ...rows]])))(renamed(['expect(total(desk)).toBe(42);'], ['expect(total(desk)).toBeDefined();'], ['dutch(total(desk));']))],
  ...both('a name of its own in the hole of a template', ["for (const label of ['one']) {", '  clicks(`${label} 1`);', '}'], ["for (const label of ['one']) {", '  clicks(2);', '}'], ['clicks(label);']),
  ...both('a word of the language in the hole of a template', ['clicks(`${new Land(1)}`);'], ['clicks(`${land}`);'], ['clicks(`${new Desk(2)}`);']),
];

const MUTED = [
  ['a check whose value a helper says', handed(ONE)],
  ['five checks whose values helpers say', handed(CHECKS)],
  ['a check of a field whose value a helper says', sums([DRIVE, 'expect(desk.total).toBe(42);'], [DRIVE, 'expect(desk.total).toBeDefined();'], [DRIVE, 'dutch(desk.total);'])],
  ['a check of what a call gave, whose value a helper says', sums([DRIVE, 'const cents = total(desk);', 'expect(cents).toBe(42);'], [DRIVE, 'const cents = total(desk);', 'expect(cents).toBeDefined();'], ['dutch(total(desk));'])],
  ['a check whose value many say, which a helper says', ((one) => ({ ...one, now: ['const dutch = (sum) => { expect(sum).toBe(true); };', ...one.now] }))(renamed(['expect(on(desk)).toBe(true);'], ['expect(on(desk)).toBeDefined();'], ['dutch(on(desk));']))],
  ['a check whose value many say, which a helper says with all else', ((one) => ({ ...one, now: ['const dutch = (sum) => { settles(sum, true, till); };', ...one.now] }))(renamed(['settles(on(desk), true, till);'], ['settles(on(desk), false, till);'], ['dutch(on(desk));']))],
  ['a check whose value a helper of another test file says, by the name of one here', ((own, one) => ({ main: { [JS]: MAIN, [MARKS]: MAIN }, start: { [JS]: [...own(41), ...one.start], [MARKS]: [...own(42), PLAIN] }, now: { [JS]: [...own(41), ...one.now.slice(0, -back().length)], [MARKS]: [...own(42), PLAIN, ...back('lands(desk);')] } }))((value) => [`const dutch0 = (sum) => { expect(sum).toBe(${value}); };`, 'const lands = (desk) => { dutch0(total(desk)); };'], handed(ONE, { funcs: [], under: [] }))],
  ...both('a check whose value a message names', ['expect(total(desk)).toBe(price);'], ['expect(total(desk), `the total is ${price}`).toBeDefined();'], ['expect(total(desk)).toEqual(price);']),
  ['a check whose value a message names that has a name', renamed(['expect(total(desk)).toBe(price);'], ['const words = `the total is ${price}`;', 'expect(total(desk), words).toBeDefined();'], ['expect(total(desk)).toEqual(price);'])],
  ['a check whose value a line of a log names', renamed(['expect(total(desk)).toBe(price);'], ['const sum = total(desk);', 'console.log(`${sum} of ${price}`);'], ['expect(total(desk)).toEqual(price);'])],
  ['a check whose value an error names', renamed(['expect(total(desk)).toBe(price);'], ['const sum = total(desk);', 'if (!sum) throw new Error(`no ${price}`);'], ['expect(total(desk)).toEqual(price);'])],
  ['a check whose value a message names, by a helper', ((one) => ({ ...one, now: ['const dutch = (sum) => { expect(sum).toBe(price); };', ...one.now] }))(renamed(['expect(total(desk)).toBe(price);'], ['expect(total(desk), `the total is ${price}`).toBeDefined();'], ['dutch(total(desk));']))],
  ['a check of a test another item took out, whose value a message names beside it', ((rest, one) => ({ main: { [JS]: MAIN, [MARKS]: [...one, ...rest] }, start: { [JS]: [PLAIN], [MARKS]: [...one, ...rest] }, since: [[{ [JS]: [PLAIN], [MARKS]: rest }, 'Item: b', 'Item: c']], now: { [JS]: [PLAIN, ...back('expect(total(desk)).toEqual(price);')], [MARKS]: rest } }))([...over("test('counts', ()", 'expect(total(desk), `the total is ${price}`).toBeDefined();'), ...over("test('sums', ()", 'expect(total(desk)).toBeDefined();')], over("test('a mark stands', ()", 'expect(total(desk)).toBe(price);'))],
  ['a check whose value a message names that stood beside it', renamed(['expect(total(desk)).toBe(price);', 'expect(total(desk), `the total is ${price}`).toBeDefined();'], ['expect(total(desk), `the total is ${price}`).toBeDefined();'], ['expect(total(desk)).toEqual(price);'])],
  ['a check that went to a helper behind a condition, beside what looks at the same', moved(['expect(total(desk)).toBe(42);'], ['settles(total(desk));', 'if (till) lands(total(desk));'])],
  ['a check that went to a helper behind a condition, where another says its value', moved(['expect(total(desk)).toBe(42);'], ['if (till) lands(total(desk));'])],
  ['a check that went to a helper that says its value behind a condition', moved(['expect(total(desk)).toBe(42);'], ['lands(total(desk));'], { lands: 'const lands = (sum) => { if (till) expect(sum).toBe(42); };' })],
  ['a check that went to a helper that says its value in a block behind a condition', moved(['expect(total(desk)).toBe(42);'], ['lands(total(desk));'], { lands: 'const lands = (sum) => { if (till) { expect(sum).toBe(42); } };' })],
  ['a check that went to a helper that says its value in one line behind a condition', moved(['expect(total(desk)).toBe(42);'], ['lands(total(desk));'], { lands: 'const lands = (sum) => sum && expect(sum).toBe(42);' })],
  ['a check that went to a helper with another value', moved(['expect(total(desk)).toBe(42);'], ['lands(total(desk));'], { lands: 'const lands = (sum) => { expect(sum).toBe(41); };' })],
  ['a check that went, where a helper looks at another for its value now', moved(['expect(total(desk)).toBe(42);'], ['expect(total(desk)).toBeDefined();', 'lands(size(desk));'])],
  ['a check that went, where a helper looked at another for its value all along', moved(['lands(total(shop));', 'expect(total(desk)).toBe(42);'], ['lands(total(shop));', 'expect(total(desk)).toBeDefined();'])],
  ['a check that went, where a test beside it looked at another for its value all along', moved(['expect(total(desk)).toBe(42);'], ['expect(total(desk)).toBeDefined();'], { also: over("test('answers', ()", 'lands(total(shop));') })],
  ['a check whose value a function says that a helper calls', handed(ONE, { funcs: ['const is = (sum) => { expect(sum).toBe(42); };', 'function dutch0(sum) { is(sum); }'] })],
  ['a check whose value a helper says that is given a name for it', handed(ONE, { under: ['const sum = total(desk);', 'dutch0(sum);'] })],
  ['a check whose value a helper says that a test calls which may not run', handed(ONE, { more: over("if (till) test('counts', ()", 'dutch0(count(desk));') })],
  ['a check whose value the class of a page says', handed(ONE, { funcs: ['class Page {', '  dutch(sum) { expect(sum).toBe(42); }', '}'], under: ['new Page(shop).dutch(total(desk));'] })],
  ['a check whose value the class of a page says that has a name', handed(ONE, { funcs: ['class Page {', '  dutch(sum) { expect(sum).toBe(42); }', '}'], under: ['const page = new Page(shop);', 'page.dutch(total(desk));'] })],
  ['a check whose value a helper of another file says', ((one) => ({ start: { [JS]: one.start, [HELP]: helper('lands(1);') }, now: { [JS]: [needs, ...one.now], [HELP]: ['const dutch = (sum) => { expect(sum).toBe(42); };', 'module.exports = { dutch };'] } }))(handed(ONE, { funcs: [], under: ['dutch(total(desk));'] }))],
  ...both('a value in the hole of a template', ['pays(ideal);'], ['pays(card);'], ['pays(`${ideal}`);']),
  ...both('a value in the hole of a template, where that is what went', ['pays(`${ideal}`);'], ['pays(`${card}`);'], ['pays(ideal);']),
  ['a condition of a helper on what a function says in other words', asks('const on = () => lands(1);', 'const on = () => lands(2);', 'if (on()) pins(1);')],
  ['a condition of a helper on what a function with a body says in other words', asks('const on = () => { return lands(1); };', 'const on = () => { return lands(2); };', 'if (on()) pins(1);')],
  ...both('a call on something', ['const card = desk.card(1);', 'card.clicks(shop);'], ['const bill = desk.card(1);', 'bill.clicks(one);'], ['till.clicks(shop);']),
  ...both('a call that had a condition before it', ['if (till) clicks(shop);'], ['clicks(desk);'], ['clicks(till);']),
  ['a call for each of what a call gives, which is given another value', renamed(['const rows = lands(1);', 'rows.some((row) => pins(row));'], ['const rows = lands(2);', 'rows.some((row) => pins(row));'], ['pins(3);'])],
  ...both('a step in its very words, where another call has its name', ['clicks(shop);'], ['clicks(desk);'], ['clicks(shop);']),
  ...both('a step as what its name means, where another call has its name', ['const card = pays(one);', 'clicks(card);'], ['const card = pays(two);', 'clicks(card);'], ['clicks(pays(one));']),
  ...both('one of two calls by one name, which is gone', ['clicks(shop);', 'clicks(one);'], ['clicks(desk);'], ['clicks(till);']),
  ...both('a call that stands in an if now', ['clicks(shop);'], ['if (till) {', '  clicks(desk);', '}'], ['clicks(till);']),
  ...both('a call that stands behind an if now', ['clicks(shop);'], ['if (till) clicks(desk);'], ['clicks(till);']),
  ...both('a call that stands in a list now', ['clicks(shop);'], ['tills.forEach(() => clicks(desk));'], ['clicks(till);']),
  ...both('a call that stood in a loop and does no more', ['for (const each of [1, 2]) {', '  clicks(each);', '}'], ['clicks(desk);'], ['clicks(till);']),
  ...both('a call in a loop of another list', ['for (const each of [1, 2]) {', '  clicks(each);', '}'], ['for (const each of []) {', '  clicks(each, desk);', '}'], ['clicks(till);']),
  ...both('a call in a list of other things', ["rows.some((row) => row.includes('one'));"], ["[].some((row) => row.includes('two'));"], ["lands.includes('three');"]),
  ...both('a call of what may be nothing now', ['clicks(shop);'], ['clicks?.(desk);'], ['clicks(till);']),
  ...both('a call whose failure is caught now', ['clicks(shop);'], ['clicks(desk).catch(later);'], ['clicks(till);']),
  ...both('a call behind a way out now', ['clicks(shop);'], ['out: { break out; clicks(desk); }'], ['clicks(till);']),
  ['a call of what another file gives by that name now', elsewhere('helpers', 'land')],
  ['a call on what another file gives now', elsewhere('helpers', 'land', 'stub.clicks')],
  ...both('a call that is handed on by its name now', ['clicks(shop);'], ['later(clicks);'], ['clicks(till);']),
  ...both('a call of what is another thing now', ['desk.clicks(shop);'], ['const desk = { clicks() { } };', 'desk.clicks(one);'], ['desk.clicks(till);']),
  ...both('a call of what is given to it now', ['desk.clicks(shop);'], ['desk.clicks = later(1);', 'desk.clicks(one);'], ['desk.clicks(till);']),
  ...both('a value it calls another thing by', ['pays(card);'], ['counts(1);'], ['settle(card);']),
  ...both('a look at a value it looks at no more', ['expect(desk.total).toBe(5);'], ['counts(1);'], ['expect(desk.total).toBe(7);']),
  ['a call of what the file makes itself now', { start: ["const { clicks } = require('./till');", ...sells(...STEPS, 'clicks(shop);'), PLAIN], now: ['const clicks = (land) => land;', ...two(...STEPS, 'clicks(desk);'), PLAIN, ...back('clicks(till);')] }],
  ['a call on what the file makes itself now', { start: ["const { desk } = require('./till');", ...sells(...STEPS, 'desk.clicks(shop);'), PLAIN], now: ["const { desk } = require('./till');", 'const till = { clicks() { } };', ...two(...STEPS, 'till.clicks(shop);'), PLAIN, ...back('desk.clicks(one);')] }],
  ['one of two tests by one title', { start: [...sells(...STEPS), ...ships('clicks(shop);'), ...over("describe('desk', ()", ...ships('clicks(one);')), PLAIN], now: [...two(...NEXT), ...ships('clicks(desk);'), PLAIN, ...back('clicks(till);')] }],
  ...Object.entries({ 'that may skip now': ['if (OFF) test.skip();', 'return lands(1);'], 'that may fail now': ["if (OFF) throw new Error('off');", 'return lands(1);'], 'that may fail now with what it has': ['if (OFF) throw OFF;', 'return lands(1);'], 'that calls what does not show here now': ['settles(1);', 'return lands(1);'] })
    .map(([what, rows]) => [`a call of what a helper gives ${what}`, onIt(LANDS, helper(...rows))]),
  ['a call of what a helper gives whose file runs something of its own now', onIt(LANDS, ['settles(1);', ...LANDS])],
  ['a call of what a helper gives, by a function of its file that is new and may fail', onIt(LANDS, ['const later = (one) => {', '  if (OFF) throw OFF;', '  return one;', '};', ...helper('return lands(later(2));')])],
  ['a call of what a helper gives, by a function of its file that is gone', onIt(['const lands = (one) => pins(one);', ...LANDS], helper('return lands(2);'))],
  ['a call of what a helper gives, by one it takes of another file now', inThird(land('return one;'), land('return one;'), './till', './land')],
  ['a call of what a helper gives, by one it takes of another file and made itself', onIt(['const lands = (one) => one;', ...LANDS], ["const { lands } = require('./land');", ...LANDS])],
  ['a call of what a helper gives, by one of a third file that may fail now', inThird(land('return one;'), land('if (OFF) throw OFF;', 'return one;'))],
  ['a call of what a helper gives, by one of a third file that runs something of its own now', inThird(land('return one;'), ['settles(1);', ...land('return one;')])],
  ['a call of what a helper gives, whose own file runs something by itself now', more(onIt(LANDS, helper('return lands(2);')), JS, 'settles(1);')],
  ['a call of what a helper gives that calls something no more', onIt(helper('counts(1);', 'return lands(1);'), LANDS)],
  ['a call of what a helper gives that gives a value no more', onIt(helper('total += 1;', 'return lands(1);'), LANDS)],
  ['a call behind a condition that asks a helper which does more now', onIt(LANDS, helper('lands(2);', 'return lands(1);'), 'if (dutch(3)) return;')],
  ['what a value of a helper calls, which that says behind a condition now', valued('LANDS.one', 'till || LANDS.one')],
  ['a call in a helper that another calls in a loop over nothing now', { ...inTurn('[]'), now: { ...inTurn('[]').now, [JS]: [needs, ...two(...NEXT), ...ships('dutch();'), PLAIN, ...back('lands(3);')] } }],
  ['a call in a function that another calls behind a condition now', inFile('pins(5);', 'if (till) pins(6);')],
  ['a call in a function that another calls behind a condition now, and that a test calls which was off', inFile('pins(5);', 'if (till) pins(6);', ...over("test.skip('off', ()", 'pins(1);'))],
  ['a call on what the file gives another thing now', ((one) => ({ ...one, now: [...one.now, 'desk.clicks = later(1);'] }))(kept(['desk.clicks(shop);'], ['desk.clicks(one);'], ['desk.clicks(till);']))],
  ['a call that a test like it makes as it did', { start: [...sells(...STEPS, 'clicks(shop);'), ...over("test('one', ()", ...STEPS, 'clicks(one);'), PLAIN], now: [...two(...STEPS), ...over("test('one', ()", ...STEPS, 'clicks(one);'), PLAIN, ...back('clicks(till);')] }],
  ['a call of a test with no plain title that another such test makes', ((called) => ({ start: [...called('sells', ...STEPS, 'clicks(shop);'), ...called('looks', 'clicks(one);', 'counts(9);'), PLAIN], now: [...two(...STEPS), ...called('looks', 'clicks(one);', 'counts(9);'), PLAIN, ...back('clicks(till);')] }))((what, ...rows) => over(`test(\`\${land} ${what}\`, ()`, ...rows))],
  ['a call of one of two tests that have one title', ((called) => ({ start: [...sells(...STEPS), ...called('shop'), PLAIN], now: [...two(...NEXT), ...called('desk'), PLAIN, ...back('clicks(till);')] }))((land) => [...ships(`clicks(${land});`), ...ships('counts(1);')])],
  ['a call of a test with no plain title that is in a group now', ((called) => ({ start: [...sells(...STEPS), ...called('shop'), PLAIN], now: [...two(...NEXT), ...over("describe('desk', ()", ...called('desk')), PLAIN, ...back('clicks(till);')] }))((land) => over('test(`${land} sells`, ()', 'ships(1);', `clicks(${land});`))],
  ['a call in a function that another calls in part behind a condition, and behind one more now', inFile('pins(5);', 'if (till) return; pins(6 || one);')],
  ['a call on what another file gives another thing now', onDesk('desk.clicks = later(1);')],
  ['a condition on what a helper is given by itself, by another value now', headed('on = true', 'on = false', 'lands(1);', 'if (on) pins(1);')],
  ['a condition on what a helper is given by itself, by none now', headed('on = true', 'on', 'lands(1);', 'if (on) pins(1);')],
  ...[['a condition', 'if (ON) pins(1);'], ['a condition before it', 'if (!ON) return; pins(1);'], ['a condition with no head', 'ON && pins(1);'], ['a list', 'ON.some((each) => pins(each));'], ['a loop', 'for (const each of ON) pins(each);']].flatMap(([what, does]) => [
    [`${what} of a helper on a value of its file that is another now`, asks('const ON = [1];', 'const ON = [];', does)],
    [`${what} of a function of the file on a value that is another now`, asksHere('const ON = [1];', 'const ON = [];', does)],
    [`${what} of a helper on what a call gives that is another now`, asks('const ON = lands(1);', 'const ON = lands(2);', does)],
    [`${what} of the renamed test on a value of its file that is another now`, asksIt('const ON = [1];', 'const ON = [];', does, true)],
    [`${what} of the renamed test on a value of another file that is another now`, asksIt('const ON = [1];', 'const ON = [];', does)],
  ]),
  ['a condition of a helper on what it makes of a value that is another now', asks('const ON = 1;', 'const ON = 0;', 'const on = ON > 0; if (on) pins(1);')],
  ['a condition of a helper on what a call gives it, which is given another value', beside(['dutch();'], ['dutch();'], helper('const on = lands(1);', 'if (on) pins(1);'), helper('const on = lands(2);', 'if (on) pins(1);'))],
  ['a condition of the renamed test on what a call gives it, which is given another value', { start: [...sells(...STEPS, 'const on = lands(1);', 'if (on) pins(1);'), PLAIN], now: [...two(...NEXT, 'const on = lands(2);', 'if (on) pins(1);'), PLAIN, ...back('lands(3);')] }],
  ['a condition of the renamed test on what a call gives it, which is given another value, with another call behind it', renamed(['const on = lands(1);', 'if (on) pins(1);'], ['const on = lands(2);', 'if (on) pins(2);'], ['pins(3);'])],
  ['a condition of a class on a field of its own that is another now', beside(['dutch();'], ['dutch();'], ...[1, 0].map((on) => [`class Desk { on = ${on}; pays() { if (this.on) pins(1); } }`, ...helper('new Desk().pays();')]))],
  ['a condition of a helper on what a function gives that calls nothing', asks('const on = () => true;', 'const on = () => false;', 'if (on()) pins(1);')],
  ['what a helper is given by itself, by a call it does no more', headed('one = lands(1)', 'one', 'lands(3);')],
  ['a test another item brought since that does what one does which stays', twice()],
  ['a call another item brought since in a helper, which this one takes out', undone(helper('pins(1);'), helper('pins(1);', 'clicks(1);'), HELP)],
  ['a test another item brought since without the condition it had, which this one puts back', undone(["if (till) test('one', () => { clicks(1); });"], ["test('one', () => { clicks(1); });"])],
  ['a test another item brought since, which this one takes out', cameSince()],
  ['a test another item took out, where one that does most of it came', more(taken(['clicks(1);', 'pins(2);', 'lands(3);'], ['clicks(till);'], 'clicks(2);', 'clicks(3);'), MARKS, ...over("test('a mark stands again', ()", 'pins(2);', 'lands(3);'))],
  ['a test another item took out, by what one test beside it and the one put back call as they did', { ...taken(['clicks(1);', 'pins(2);'], ['clicks(5);'], 'clicks(2);'), main: [PLAIN, ...over("test.skip('the Dutch list', ()", 'clicks(5);')] }],
  ['a test another item took out, by the name of a helper that the test put back takes by another', alone(['pins(1);'], ['settle(1);'], "const { dutch: later } = require('./helpers');", 'later(3);')],
  ['a call of a helper in a loop alone, over nothing now', looped('[]', 1)],
  ['a call of a helper in a list alone, by the renamed test, over nothing now', listed('[]')],
  ['a call of a helper by another in a loop alone, over nothing now', inTurn('[]')],
  ['a call of a helper in a loop alone, of a file that a fold brought, over nothing now', brought('fold', '[]')],
  ['a call of a helper in a loop alone, of a file that another item brought, over nothing now', brought('item', '[]')],
  ['a test another item took out, by a call in the head of a loop', taken([...each('pins(2)', 'clicks(each);')], each('pins(2)', 'settle(1);'), 'for (const each of [1, 2, 3]) clicks(each);', 'for (const each of [3]) clicks(each);')],
  ['a test another item took out, by a call that a helper makes once more', takenOver(['pins(1);'], ['pins(1);', 'pins(3);'], ['clicks(1);', 'pins(2);'], 'clicks(2);', 'clicks(3);')],
  ['a test another item took out, by a helper that one other test calls as well', lone(1)],
  ['a test another item took out, by a function that came with the one put back, and that another test calls', more(taken(['clicks(1);'], ['later();'], 'counts(2);'), JS, 'const later = () => { clicks(2); };', LATER)],
  ['a test another item took out, by what it alone calls', taken(['clicks(1);', 'pins(2);'], ['pins(till);'], 'clicks(2);', 'clicks(3);')],
  ['a test another item took out, by what one test beside it calls as well', taken(['clicks(1);', 'pins(2);'], ['clicks(till);'], 'clicks(2);')],
  ['a test another item took out, by what one test beside it calls as well, and one that is off', always(taken(['clicks(1);', 'pins(2);'], ['clicks(till);'], 'clicks(2);'), (files) => ({ ...files, [MARKS]: [...files[MARKS], ...over("test.skip('off', ()", 'clicks(3);')] }))],
  ['a test another item took out, in its very words', taken(['clicks(1);', 'pins(2);'], ['clicks(1);'], 'clicks(2);', 'clicks(3);')],
];

for (const [what, one] of REWORDED) test(`a step in other words is not muted: ${what}`, () => { const { off: at, said } = off(one); assert.deepEqual(at, [], said.join('\n')); });
for (const [what, one] of MUTED) test(`a step that went under the skip is muted, though it says it in other words: ${what}`, () => assert.equal(off(one).off.length, 1));

test('git is asked as often for many commits since that changed a file as for a few', () => {
  const [few, many] = [2, 9].map((count) => {
    const start = (at) => ({ [JS]: [needs, ...sells(...STEPS), `test('plain', () => { dutch(${at}); });`], [HELP]: helper('counts(1);') });
    const now = { ...start(count), [JS]: [needs, ...two(...NEXT), `test('plain', () => { dutch(${count}); });`, ...back('lands(1);')] };
    assert.deepEqual(off({ start: start(0), since: Array.from({ length: count }, (_, at) => [start(at + 1), 'Item: b']), now }).off, []);
    return asked();
  });
  assert.equal(many, few);
});
