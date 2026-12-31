'use strict';

// An answer for a test put back where a running test loses a check, and the test put back says that check where a name in it has another value: by a
// function that it is handed to, or by other names (run-test-moved.cjs, run-test-under.cjs). The very line in a function that no running test calls is
// refused, unless others of its file do the check still. All else is told first, as surely lost. Where the running test keeps a check of that form which asks
// something else, the place is told next, since it stands there in the very words of a step that this may have lost.

const { test } = require('node:test');
const assert = require('node:assert');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const HELP = 'web/support/says.js';
const LABELS = 'web/labels.test.js';
const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), head.includes('=>') ? '});' : '}'];
const runs = (title, ...rows) => over(`test('${title}', async () =>`, 'const page = app.page;', ...rows);
const own = (name) => [`await fills(page, '${name}');`, `expect(await reads(page, '${name}')).toBe('${name}');`];
const TITLE = 'the Dutch list';
const SHOWN = "const shown = await reads(page, 'title');";
const CHECK = "expect(shown).toContain('Lines');";
const sells = (...rows) => runs('sells', ...own('one'), SHOWN, ...rows, ...own('two'), ...own('three'));
const put = (...rows) => over(`test.skip('${TITLE}', async () =>`, 'const page = app.page;', "await opens(page, 'Dutch');", ...rows);
/**
 * What the answer comes to where the test put back says `calls` and the file has the rows `made`, or `HELP` those: `refused`, `lost` or `very`, the row it is refused for,
 * that is told first or that is told next, or none of these. The running test does the rows `left` in the place of the check, or of the rows `was`, another one says `asks` and has `top` above it since, and `taken` is how the file takes `HELP`. As many `others` as it says are running tests that do the check as well, with `runsToo` a running test calls the function, with `held` the base's own test says the same, and `labels` are the rows of a second test file, which the item changes as well.
 */
function answered({ made = [], calls = [], apart = false, others = 0, runsToo = false, held = false, was = [CHECK], left = [], asks = [], top = [], taken = "import { says } from './support/says.js';", labels = null }) {
  const takes = apart ? [taken] : [];
  const beside = [...Array.from({ length: others }, (_, at) => runs(`other ${at}`, ...own(`other ${at}`), SHOWN, CHECK)).flat(), ...runs('asks', ...own('asks'), ...(runsToo ? calls : []))];
  const since = [...top, ...runs('since', ...own('since'), ...asks)];
  const file = (rows, back, has) => ({ ...(apart && has ? { [HELP]: made } : {}), [JS]: [...(has ? takes : []), ...rows, ...beside, ...back, ...(has && !apart ? made : [])] });
  const has = held || runsToo;
  const now = file([...sells(...left), ...since], put(...calls, "await closes(page, 'now');"), true);
  const item = { main: file(sells(...was), put(...(held ? calls : [])), has), start: file([...sells(...was), ...runs('counts', "await opens(page, 'Count');")], [], has), now };
  if (labels) for (const [key, more] of [['main', []], ['start', []], ['now', runs('more', ...own('more'))]]) item[key] = { ...item[key], [LABELS]: [...labels, ...more] };
  const { off, guarded } = answeredOver(item, [[`${JS}: ${TITLE}`, 'each was held against what stands now']]);
  const rowAt = (by, line) => now[by][line - 1].trim();
  const [refused] = off.flatMap(({ unanswered }) => (unanswered ? [unanswered] : []));
  const at = / at (web\/[\w/.]+):(\d+)/.exec(refused ?? '');
  if (refused) return { refused: at ? rowAt(at[1], Number(at[2])) : refused };
  const may = guarded.flatMap(({ answer }) => answer?.may ?? []);
  const told = ['lost', 'very'].map((kind) => [kind, may.filter((one) => one[kind]).map((one) => rowAt(one.at.file, one.at.line)).join(' ; ')]);
  assert.deepEqual(may.map((one) => (one.lost ? 0 : one.very ? 1 : 2)), may.map((one) => (one.lost ? 0 : one.very ? 1 : 2)).sort(), 'those come first, in that order');
  return Object.fromEntries(told.filter(([, rows]) => rows !== ''));
}

const CALL = "says('Lines of today');";
const VERY = {
  'a function': [over('function says(shown)', CHECK), CALL],
  'an async one, handed a text of the page': [over('async function says(shown)', CHECK), "await says(await reads(page, 'row'));"],
  'an arrow without a block': [["const says = (shown) => expect(shown).toContain('Lines');"], CALL],
  'a method': [['const all = {', '  says(shown) {', `    ${CHECK}`, '  },', '};'], `all.${CALL}`],
  'a field that is taken apart': [over('function says({ shown })', CHECK), "says({ shown: 'Lines of today' });"],
  'a function that another one calls': [[...over('function says(shown)', 'tells(shown);'), ...over('function tells(shown)', CHECK)], CALL],
};
for (const [what, [made, call]] of Object.entries(VERY)) {
  const row = made.map((each) => each.trim()).find((each) => each.includes("toContain('Lines')"));
  test(`a check that went into ${what}, which only the test put back calls, is refused`, () => assert.deepEqual(answered({ made, calls: [call] }), { refused: row }));
  test(`a check that went into ${what} is told first where others do it still`, () => assert.deepEqual(answered({ made, calls: [call], others: 2 }), { lost: row }));
}
test('it is refused in a file of its own as well', () => {
  const [made, call] = VERY['a function'];
  assert.deepEqual(answered({ made: made.map((row, at) => (at === 0 ? `export ${row}` : row)), calls: [call], apart: true }), { refused: CHECK });
});

const OTHERWISE = {
  'a name of its own for what it is handed': [over('function says(text)', "expect(text).toContain('Lines');"), CALL],
  'the words handed as well': [over('function says(text, what)', 'expect(text).toContain(what);'), "says('Lines of today', 'Lines');"],
  'a name of its own for what it reads': [over('async function says(page)', "const text = await reads(page, 'row');", "expect(text).toContain('Lines');"), 'await says(page);'],
};
for (const [what, [made, call]] of Object.entries(OTHERWISE)) {
  test(`a check in a function with ${what} is told first`, () => assert.deepEqual(answered({ made, calls: [call] }), { lost: made.map((row) => row.trim()).find((row) => row.includes('toContain')) }));
}
test('a check that the test put back says itself by another name is told first', () => {
  assert.deepEqual(answered({ calls: ["const text = await reads(page, 'row');", "expect(text).toContain('Lines');"] }), { lost: "expect(text).toContain('Lines');" });
});
test('a check in a function that a running test calls as well is told first', () => {
  assert.deepEqual(answered({ made: VERY['a function'][0], calls: [CALL], runsToo: true }), { lost: CHECK });
});

test('nothing is lost there where no test calls the function, nor where the check holds another text', () => {
  assert.deepEqual(answered({ made: VERY['a function'][0] }), {});
  assert.deepEqual(answered({ made: over('function says(text)', "expect(text).toContain('Rows');"), calls: [CALL] }), {});
});
test('a check that the base\'s own skipped test has by such a function already is told first once the running test does it no more', () => {
  const [made] = VERY['a function'];
  for (const left of [[], ["expect(shown).toContain('Rows');"], ['expect(shown).toBeTruthy();'], [`// ${CHECK}`]]) assert.deepEqual(answered({ made, calls: [CALL], held: true, left }), { lost: CHECK });
});

const HOLLOW = { 'the same of another thing': 'expect(page).toContain(\'Lines\');', 'its text against itself': "expect('Lines').toContain('Lines');" };
for (const [what, row] of Object.entries(HOLLOW)) {
  test(`where the running test keeps ${what}, the check under the skip is told next, by itself and by a function, new there or not`, () => {
    const [made] = VERY['a function'];
    const own = ["const shown = await reads(page, 'row');", CHECK];
    for (const held of [false, true]) {
      assert.deepEqual(answered({ made, calls: [CALL], held, left: [row] }), { very: CHECK });
      assert.deepEqual(answered({ calls: own, held, left: [row] }), { very: CHECK });
    }
  });
}

const RUNS = "says(await reads(page, 'title'));";
const [SAYS] = VERY['a function'];
for (const [what, asks, more = {}] of [
  ['in a step of the runner', ["await test.step('it', async () => {", `  ${RUNS}`, '});']],
  ['behind a condition that may hold', [`if (page.wide) ${RUNS}`]],
  ['behind a return on such a condition', ['if (page.wide) return;', RUNS]],
  ['in a loop', ["for (const field of ['title', 'row']) says(await reads(page, field));"]],
  ['in a `try`', [`try { ${RUNS} } finally { await closes(page); }`]],
  ['in a function that it hands on', ['await expect(async () => {', `  ${RUNS}`, '}).toPass();']],
  ['where a hook came in as well', [RUNS], { top: ["test.beforeEach(async () => { await opens(app.page, 'Shop'); });"] }],
  ['by the name of the whole file', [`all.${RUNS}`], { apart: true, taken: "import * as all from './support/says.js';", calls: [`all.${CALL}`], made: SAYS.map((row, at) => (at === 0 ? `export ${row}` : row)) }],
]) test(`a check in a function that a running test does ${what} is told first, and not refused`, () => assert.deepEqual(answered({ made: SAYS, calls: [CALL], asks, ...more }), { lost: CHECK }));

for (const [what, asks] of [['behind `if (false)`', [`if (false) ${RUNS}`]], ['behind a return', ['return;', RUNS]], ['in a loop over nothing', [`for (const one of []) ${RUNS}`]]]) {
  test(`a check in a function that a running test calls ${what} alone is refused`, () => assert.deepEqual(answered({ made: SAYS, calls: [CALL], asks }), { refused: CHECK }));
}

test('a check that its test says in other words now is told first, and not refused', () => {
  for (const row of ["expect.soft(shown).toContain('Lines');", 'expect(shown).toMatch(/Lines/);', "expect(shown).toBe('Lines of the day');"]) assert.deepEqual(answered({ made: SAYS, calls: [CALL], left: [row] }), { lost: CHECK }, row);
});

test('a check that a running test of the file still says in its very line, with another value or in one other test, is told first', () => {
  const [line, made] = ["await opens(page, id, 'desk');", over('async function starts(page, id)', "await opens(page, id, 'desk');")];
  const it = { made, calls: ['await starts(page, 7);'], was: ['const id = 5;', line] };
  assert.deepEqual(answered(it), { refused: line });
  for (const more of [{ left: ['const id = 6;', line] }, { asks: ['const id = 8;', line] }]) assert.deepEqual(answered({ ...it, ...more }), { lost: line }, JSON.stringify(more));
  assert.deepEqual(answered({ ...it, left: ['return;', 'const id = 6;', line] }), { refused: line });
  assert.deepEqual(answered({ made: SAYS, calls: [CALL], others: 1 }), { lost: CHECK });
});

test('a check of a short value is refused where its test says that in a longer one now', () => {
  const was = 'expect(shown).toBe(1);';
  for (const row of ["await opens(page, 'page 1');", 'await fills(page, 100);']) assert.deepEqual(answered({ was: [was], made: over('function says(shown)', was), calls: ['says(2);'], left: [row] }), { refused: was }, row);
});

test('a step in which no value shows is told first, and not refused: many say it', () => {
  const [was, left] = [["const button = page.getByText('Save');", 'await button.click();'], ["await page.locator('#save').click();"]];
  assert.deepEqual(answered({ was, left, made: over('async function presses(button)', was[1]), calls: ["await presses(page.getByText('Dutch'));"] }), { lost: was[1] });
});

const [FS, URL_OF] = ["import { existsSync, readFileSync } from 'node:fs';", "new URL('./cart.test.js', import.meta.url)"];
const says = (rows, ...asks) => [...rows, ...runs('labels', ...asks)];
const JOURNEY = "expect(journey).toContain('Dutch');";
for (const [what, labels] of Object.entries({
  'reads as text': says([FS, `const journey = readFileSync(${URL_OF}, 'utf8');`], JOURNEY),
  'reads as text in the test itself, by all of `node:fs`': says(["import fs from 'node:fs';"], `const journey = await fs.promises.readFile(${URL_OF}, 'utf8');`, JOURNEY),
  'reads by a path that has a name': says([FS, "import path from 'node:path';", "const FILE = path.join(import.meta.dirname, './cart.test.js');", "const journey = readFileSync(FILE, 'utf8');"], 'expect(existsSync(FILE)).toBe(true);', JOURNEY),
  'reads by another name of that function': says(["const { readFileSync: textOf } = require('fs');", "const { resolve } = require('node:path');", "const journey = textOf(resolve(__dirname, './cart.test.js'), 'utf8');"], JOURNEY),
  'asks only whether it is there': says([FS], `expect(existsSync(${URL_OF})).toBe(true);`),
})) test(`a check in a function of a test file that another test file ${what} is refused`, () => assert.deepEqual(answered({ made: SAYS, calls: [CALL], labels }), { refused: CHECK }));

for (const [what, labels] of Object.entries({
  'takes the function of': says(["import { says } from './cart.test.js';"], RUNS),
  'reads as text and takes the function of': says([FS, "import { says } from './cart.test.js';", `const journey = readFileSync(${URL_OF}, 'utf8');`], JOURNEY, RUNS),
  'starts': says(["import { spawnSync } from 'node:child_process';"], `expect(spawnSync(process.execPath, [${URL_OF}.pathname]).status).toBe(0);`),
  'reads and starts by a path that has a name': says([FS, "import { fork } from 'node:child_process';", `const FILE = ${URL_OF};`, "const journey = readFileSync(FILE, 'utf8');"], JOURNEY, 'fork(FILE);'),
  'names in one `const` with one that it reads': says([FS, "import { spawnSync } from 'node:child_process';", `const LIST = new URL('./labels.txt', import.meta.url), FILE = ${URL_OF};`, "const list = readFileSync(LIST, 'utf8');"], 'expect(list).toBeTruthy();', 'expect(spawnSync(process.execPath, [FILE.pathname]).status).toBe(0);'),
  'runs in a hole of what it reads': says([FS, "import { build } from './support/runs.js';", `const FILE = ${URL_OF};`], "expect(readFileSync(`${build(FILE)}/out.txt`, 'utf8')).toBeTruthy();"),
  'reads and takes in one step': says([FS], `expect(readFileSync(${URL_OF}, 'utf8')).toBe(\`\${(await import('./cart.test.js')).says('x')}\`);`),
  'names to a function of the host by the name of one that writes a path': says([FS, "import { resolve } from './support/runs.js';"], "expect(readFileSync(await resolve('./cart.test.js'), 'utf8')).toBeTruthy();"),
  'names beside a second thing by the name of the one that reads': says(["import * as fs from 'node:fs';"], 'const fs = { readFile: (file) => import(file) };', `await fs.readFile(${URL_OF});`),
  'starts by a text with that name in it': says([FS, "import { execSync } from 'node:child_process';", `const FILE = ${URL_OF};`, "const journey = readFileSync(FILE, 'utf8');"], JOURNEY, 'execSync(`node ${FILE.pathname}`);'),
  'hands the path of on': says([FS, `export const FILE = ${URL_OF};`, "const journey = readFileSync(FILE, 'utf8');"], JOURNEY),
  'hands to a function of the host by the name of one that reads': says(["import { readFile } from './support/runs.js';"], `await readFile(${URL_OF});`),
})) test(`a check in a function of a test file that another test file ${what} is told first, and not refused`, () => assert.deepEqual(answered({ made: SAYS, calls: [CALL], labels }), { lost: CHECK }));

test('two hundred tests that each read a test file by one name are read in no more than some three times the time of none', () => {
  const timed = (row) => {
    const many = Array.from({ length: 200 }, (_, at) => runs(`label ${at}`, row, `expect(await reads(page, '${at}')).toBe('${at}');`)).flat();
    const from = process.cpuUsage();
    assert.deepEqual(answered({ made: SAYS, calls: [CALL], labels: [FS, `const FILE = ${URL_OF};`, ...many] }), { refused: CHECK });
    return process.cpuUsage(from).user;
  };
  const [none, all] = [timed("expect(existsSync('/')).toBe(true);"), timed("expect(readFileSync(FILE, 'utf8')).toContain('Dutch');")];
  assert.ok(all < 3 * none + 2_000_000, `${all} against ${none}`);
});
