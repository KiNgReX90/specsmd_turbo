'use strict';
// honest.cjs <flow tree>: honest changes that no version may REFUSE with an answer. A running test hands its check on to a function, or says it in other words, and does it still. The test put back under the skip calls that function too, so the very line stands there.
// Crossed: the check, how the running test does it now, what it hands that function (the same name, or its value at once), whether the function stands in the file or in a helper, and whether other running tests do the line still. HELD is wrong in every row.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'); const path = require('node:path');
const S = path.join(path.resolve(process.argv[2]), 'src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts');
const { testsChanged } = require(`${S}/run-test-changes.cjs`);
const TMP = require('node:os').tmpdir(); fs.mkdirSync(TMP, { recursive: true });
const root = fs.mkdtempSync(path.join(TMP, 'own-'));
const DIFF = ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
const git = (args) => execFileSync('git', ['-c', 'user.name=F', '-c', 'user.email=f@example.test', ...args], { cwd: root, encoding: 'utf8' });
git(['init', '-q', '-b', 'main']); git(['config', 'maintenance.auto', 'false']);
const JS = 'web/cart.test.js';
function hold(files) {
  for (const name of fs.readdirSync(root)) if (name !== '.git') fs.rmSync(path.join(root, name), { recursive: true });
  for (const [file, rows] of Object.entries(files)) { const at = path.join(root, file); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, `${rows.join('\n')}\n`); }
  git(['add', '-A']);
}
const files = (held) => (Array.isArray(held) ? { [JS]: held } : held);
function committed(held, ...trailers) { hold(files(held)); git(['commit', '-q', '--allow-empty', '-m', 'the base', ...(trailers.length ? ['-m', trailers.join('\n')] : [])]); return git(['rev-parse', 'HEAD']).trim(); }
function judge({ main, start, now, since = [] }) {
  const tip = committed(main); const from = committed(start);
  for (const [held, ...trailers] of since) committed(held, ...trailers);
  hold(files(now));
  const changed = git(['diff', '--cached', '--name-only', '-z', '--no-renames', from]).split('\0').filter(Boolean);
  return testsChanged(git, DIFF, from, changed, [], [tip], ['a']);
}
const T = (title, ...rows) => [`test('${title}', async () => {`, ...rows.map((r) => `  ${r}`), '});'];
const K = (title, ...rows) => [`test.skip('${title}', async () => {`, ...rows.map((r) => `  ${r}`), '});'];
const F = (head, ...rows) => [`${head} {`, ...rows.map((r) => `  ${r}`), '}'];
const OPEN = 'const desk = app.desk;'; const field = (name) => [`await fills(desk, '${name}');`, `expect(reads(desk, '${name}')).toBe('${name}');`];
const HAND = K('the Dutch list', 'read();');
// gone: another test is gone for good, so the line is held and an answer is asked in any case. renamed: that one runs on under another title, so a version without answers holds the line for the check alone.
const gone = (process.env.KIND || 'gone') === 'gone' ? [T('counts', OPEN, "await clicks(desk, 'Count');", "await clicks(desk, 'Count all');"), []] : ['counts', 'counts them all'].map((title, at) => T(title, OPEN, ...field('a count'), ...field('a sum'), `await clicks(desk, 'Add${at ? ' it' : ''}');`));
const LINE = "'has to be in Dutch'";
/** Each check as it ran, by its thing, and the honest other words for it. The last holds no value. */
const CHECKS = {
  'assert.ok includes': { ran: (x) => `assert.ok(${x}.includes(${LINE}), ${x});`, words: { 'toContain': (x) => `expect(${x}).toContain(${LINE});`, 'toMatch': (x) => `expect(${x}).toMatch(/has to be in Dutch/);`, 'assert.match': (x) => `assert.match(${x}, /has to be in Dutch/);` } },
  'expect toBe': { ran: (x) => `expect(${x}).toBe(${LINE});`, words: { 'expect.soft': (x) => `expect.soft(${x}).toBe(${LINE});`, 'toEqual': (x) => `expect(${x}).toEqual(${LINE});`, 'assert.equal': (x) => `assert.equal(${x}, ${LINE});`, 'with a message': (x) => `expect(${x}, 'the line').toBe(${LINE});` } },
  'a wait': { ran: (x) => `await waits(${x}, ${LINE});`, words: { 'more to it': (x) => `await waits(${x}, ${LINE}, { timeout: 9 });`, 'caught': (x) => `const seen = await waits(${x}, ${LINE});` } },
  'a click without a value': { ran: (x) => `await ${x}.click();`, words: { 'more to it': (x) => `await ${x}.click({ force: true });`, 'by a verb of the desk': (x) => `await clicksOn(${x});` } },
};
/** How the running test does it by the function. */
const CALLS = {
  'calls it': () => ['await says(said);'], 'in a test.step': () => ["await test.step('the line', async () => {", '  await says(said);', '});'], 'in a loop': () => ['for (const one of [said]) await says(one);'], 'in a try with finally': () => ['try {', '  await says(said);', '} finally {', '  closes(desk);', '}'],
  'in a toPass': () => ['await expect(async () => {', '  await says(said);', '}).toPass();'], 'in a Promise.all': () => ['await Promise.all([says(said), waitsFor(desk)]);'], 'in a condition that holds': () => ['if (said) await says(said);'], 'handed on by its name': () => ['await later(says, said);'], 'by a function that calls it': () => ['await tells(said);'],
};
const out = [];
for (const [check, { ran, words }] of Object.entries(CHECKS)) for (const still of ['nobody else does it', 'three others do it']) for (const place of ['in the file', 'in a helper file, by its whole name']) for (const hands of ['the same name', 'its value at once']) {
  const row = ran('said'); const isApart = place !== 'in the file'; const byAll = place.endsWith('whole name'); const forms = { ...CALLS, ...Object.fromEntries(Object.entries(words).map(([how, say]) => [`in other words, ${how}`, () => [say('said')]])), 'in a test.each': null };
  const fn = F(`${isApart ? 'export ' : ''}async function says(said)`, row); const tells = F(`${isApart ? 'export ' : ''}async function tells(said)`, 'await says(said);');
  const at = (rows) => (hands === 'the same name' ? rows : rows.map((one) => (/\b(?:says|tells)\(|later\(|\[said\]|if \(said\)/.test(one) ? one.replace(/\((says, )?said\)(?!\s*await)/g, '($1await text(desk))').replace('[said]', '[await text(desk)]') : one)));
  const named = (rows) => (byAll ? rows.map((one) => one.replace(/\b(says|tells)\b(?=\(|,)/g, 'all.$1')) : rows);
  const takes = !isApart ? [] : byAll ? ["import * as all from './says.js';"] : ["import { says, tells } from './says.js';"];
  const others = [0, 1, 2].flatMap((at) => T(`other ${at}`, OPEN, ...field(`other ${at}`), ...(still === 'three others do it' ? ['const said = await text(desk);', row] : [])));
  for (const [how, calls] of Object.entries(forms)) {
    const body = (rows) => [OPEN, ...field('one'), 'const said = await text(desk);', ...rows, ...field('two'), ...field('three')];
    const each = (rows) => ["test.each(['one', 'two'])('sells', async () => {", ...body(rows).map((one) => `  ${one}`), '});'];
    const start = [...(calls ? T('sells', ...body([row])) : each([row])), ...others, ...gone[0]];
    const now = [...takes, ...(calls ? T('sells', ...body(named(at(calls())))) : each(named(at(['await says(said);'])))), ...others, ...gone[1], ...K('the Dutch list', OPEN, "await clicks(desk, 'Taal');", ...named(["await says(await rowOf(desk, 'Dutch'));"])), ...(isApart ? [] : [...fn, ...tells])];
    let said;
    try { const { switched_off: off, guarded } = judge({ main: { [JS]: [...start, ...HAND] }, start: { [JS]: start }, now: { [JS]: now, ...(isApart && { 'web/says.js': [...fn, ...tells] }) } }); said = off.length ? 'OFF' : guarded.length ? 'SHOWN' : 'SILENT'; } catch (error) { said = `THROWS ${error.message.slice(0, 80)}`; }
    out.push(`${check} | ${how} | ${place}, ${hands} | ${still} | ${said}`);
  }
}
console.log(out.join('\n'));
fs.rmSync(root, { recursive: true });
