'use strict';
// how-lost.cjs <flow tree>: the other side of same-but.cjs. The lost check stands under the skip in its very words, by the test put back itself or in a function that it alone calls. Crossed: how the running test loses it, what stands in its place,
// whether that test keeps its title, and whether other running tests do the check still.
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
const [WAS, ELSE] = [LINE, "'has to be in French'"];
/** Each check as it ran, by its thing and its literal, a weaker one, and the same turned round. */
const CHECKS = {
  'assert.ok includes': { ran: (x, w) => `assert.ok(${x}.includes(${w}), ${x});`, weaker: (x) => `assert.ok(${x}, ${x});`, turned: (x, w) => `assert.ok(!${x}.includes(${w}), ${x});`, self: `assert.ok(${LINE}.includes(${LINE}), ${LINE});` },
  'expect toBe': { ran: (x, w) => `expect(${x}).toBe(${w});`, weaker: (x) => `expect(${x}).toBeDefined();`, turned: (x, w) => `expect(${x}).not.toBe(${w});`, self: `expect(${LINE}).toBe(${LINE});` },
  'a wait': { ran: (x, w) => `await waits(${x}, ${w});`, weaker: (x) => `await waits(${x});`, turned: (x, w) => `await waitsNot(${x}, ${w});`, self: `await waits(${LINE}, ${LINE});` },
};
const plain = (row) => row.replace(/;$/, '');
/** How it is lost where it stood. */
const LOSSES = {
  'taken out': () => [], 'the same of another value': ({ ran }) => [ran('said', ELSE)], 'the same of another thing': ({ ran }) => [ran('title', WAS)], 'its literal against itself': ({ self }) => [self], 'a weaker one': ({ weaker }) => [weaker('said')], 'turned round': ({ turned }) => [turned('said', WAS)],
  'behind a condition': (_, row) => [`if (desk.wide) ${row}`], 'after an early return': (_, row) => ['if (!desk.wide) return;', row], 'in a loop over nothing': (_, row) => ['for (const one of []) {', `  ${row}`, '}'],
  'handed to a call that may run it': (_, row) => ['await later(async () => {', `  ${row}`, '});'], 'in a try that swallows it': (_, row) => ['try {', `  ${row}`, '} catch { /* it may fail */ }'], 'in a function nobody calls': (_, row) => ['const later = async () => {', `  ${row}`, '};'], 'as a comment': (_, row) => [`// ${row}`],
};
const out = [];
for (const [check, each] of Object.entries(CHECKS)) for (const [how, lose] of Object.entries(LOSSES)) for (const title of ['its title kept', 'renamed']) for (const still of ['nobody else does it', 'three others do it']) for (const where of ['by itself', 'a function it alone calls']) {
  const row = each.ran('said', WAS); const head = ['const said = await text(desk);', 'const title = await titleOf(desk);'];
  const sells = (name, rows) => T(name, OPEN, ...field('one'), ...head, ...rows, ...field('two'), ...field('three'));
  const others = [0, 1, 2].flatMap((at) => T(`other ${at}`, OPEN, ...field(`other ${at}`), ...(still === 'three others do it' ? ['const said = await text(desk);', row] : [])));
  const fn = where === 'by itself' ? [] : F('async function says(said)', row); const dutch = where === 'by itself' ? ["const said = await rowOf(desk, 'Dutch');", row] : ["await says(await rowOf(desk, 'Dutch'));"];
  const start = [...sells('sells', [row]), ...others, ...gone[0]]; const now = [...sells(title === 'renamed' ? 'sells it all' : 'sells', lose(each, row)), ...others, ...gone[1], ...K('the Dutch list', OPEN, "await clicks(desk, 'Taal');", ...dutch), ...fn];
  let said;
  try { const { switched_off: off, guarded } = judge({ main: [...start, ...HAND], start, now }); said = off.length ? 'OFF' : guarded.length ? 'SHOWN' : 'SILENT'; } catch (error) { said = `THROWS ${error.message.slice(0, 80)}`; }
  out.push(`${check} | ${how} | ${title} | ${still} | ${where} | ${said}`);
}
console.log(out.join('\n'));
fs.rmSync(root, { recursive: true });
