'use strict';

// A set-up that takes something of a script which ends its own process where it is started by itself: that ends no test that takes the script.

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const beside = (name) => path.posix.join(path.posix.dirname(JS), name);
const block = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), '}'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const EXIT = 'process.exit(1);';
const WAIT = "await t.wait('modal', { element: true });";
const ASKS = "if (!t.app) throw new Error('no app');";

/** What a step behind the set-up of a test is told as, where `lane.cjs` holds the `rows`, the file of the test `own`, and that set-up is said as `is` and no more as `was`: `held`, or the lines it may stand at. */
function toldOf(rows, was, is, own = [], more = {}) {
  const boots = rows.some((row) => /function boot/.test(row)) ? [] : ['async function boot(more) {', '  return await spawned(more);', '}'];
  const lib = {
    [beside('desk.cjs')]: ["const { boot } = require('./lane.cjs');", 'async function start(more) {', '  return await boot(more);', '}', 'async function opens(n) { return await press(n); }', 'module.exports = { start, opens };'],
    [beside('lane.cjs')]: [...boots, ...rows, 'module.exports = { boot };'],
    ...more,
  };
  const head = ["const { start, opens } = require('./desk.cjs');", ...own, "test('plain', () => { plain(); });"];
  const skipped = (...steps) => over("test.skip('the Dutch list', async ()", ...steps);
  const { off, guarded } = answeredOver({
    main: { [JS]: [...head, ...skipped('await read(1);')], ...lib },
    start: { [JS]: [...head, ...over("test('sinks', ()", 'sinks(1);', 'counts(3);'), ...over("test('ships', async ()", ...was, ASKS, WAIT, 'rests(1);')], ...lib },
    now: { [JS]: [...head, ...over("test('ships', async ()", ...is, ASKS, WAIT, 'rests(1);'), ...skipped('await read(1);', WAIT)], ...lib },
    helps: (file) => file === beside('desk.cjs'),
  }, [[`${JS}: the Dutch list`, 'each was held']]);
  return off.length > 0 ? 'held' : guarded[0].answer.may.map(({ step }) => step).join();
}

const SETS_UP = {
  'with another value': [["const t = await start({ warm: '2' });"], ['const t = await start({ ...warmed(2) });']],
  'once more': [['let t = await opens(1);'], ['let t = await opens(1);', 't = await start();']],
};
const TOLD = "t . wait ( 'modal' , { element : true } )";

const STARTED = {
  'a block by the module': block('if (require.main === module)', EXIT),
  'one line by the module': ['if (require.main === module) process.exit(main());'],
  'its own address beside what was started': block("if (import.meta.url === pathToFileURL(resolve(process.argv[1] || '')).href)", EXIT),
  'its own path behind another condition': block('if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))', ...block('if (a)', EXIT)),
  'a call that is given its address': block("if (process.argv.includes('--prove') && startedAsCli(import.meta.url))", ...block("if (process.platform !== 'win32')", EXIT)),
  'a function that only such a line calls': ['function watch() {', '  process.exit(0);', '}', 'if (startedAsCli(import.meta.url)) watch();'],
  'the word of the language for it': ['if (import.meta.main) process.exit(1);'],
  'its own address beside one in a template': ['if (import.meta.url === `file://${process.argv[1]}`) process.exit(1);'],
  'its own path beside the name of the module': ['if (require.main?.filename === __filename) process.exit(1);'],
  'a call that is given both paths': ['if (isMainModule(import.meta.url, process.argv[1])) process.exit(1);'],
  'its own path in types': ['if (resolve(process.argv[1]!) === fileURLToPath(import.meta.url)) process.exit(1);'],
  'a block in it that goes on': [...block('if (require.main === module)', 'try {', `  ${EXIT}`, '} catch (error) {', `  ${EXIT}`, '}'), 'opens(1);'],
  'a line that is a block itself': ['if (require.main === module) try {', `  ${EXIT}`, '} catch {', `  ${EXIT}`, '}'],
  'a loop that is a line itself': ['if (require.main === module) while (n < 3) {', `  ${EXIT}`, '}'],
  'a function that a line of it is given beside a list of options': ['if (require.main === module) run({ a: 1 }, () => {', `  ${EXIT}`, '});'],
  'a call that is given all there is of the file': ['if (esMain(import.meta)) process.exit(1);'],
  'what it returns there, and no exit behind it': ['async function boot(more) {', '  if (require.main === module) return main();', '  return await spawned(more);', '}'],
};
const ENDS = {
  'a condition of another kind': block("if (process.platform !== 'win32')", EXIT),
  'where the file is taken': block('if (require.main !== module)', EXIT),
  'either way': block('if (require.main === module || force)', EXIT),
  'where the call denies it': block('if (!startedAsCli(import.meta.url))', EXIT),
  'the other branch': ['if (require.main === module) {', '  main();', '} else {', `  ${EXIT}`, '}'],
  'a question about its address': block("if (import.meta.url.startsWith('file:'))", EXIT),
  'whether anything was started': block('if (process.argv[1])', EXIT),
  'that nothing was': ['if (require.main === undefined) process.exit(1);'],
  'its kind': ['if (typeof require.main === typeof module) process.exit(1);'],
  'either way, in brackets': ['if ((require.main === module || force)) process.exit(1);'],
  'either way, before another': ['if (require.main === module && a || b) process.exit(1);'],
  'either way, behind another': ['if (a ? b : c && require.main === module) process.exit(1);'],
  'either way, for a text': ["if (require.main === module || 'x') process.exit(1);"],
  'either way, as a path': ['if (resolve(__filename || process.argv[1]) === __filename) process.exit(1);'],
  'a function, which always holds': ['if (() => a && require.main === module) process.exit(1);'],
  'the denial of all of it': ['if (!(import.meta.url === pathToFileURL(process.argv[1]).href)) process.exit(1);'],
  'the denial of it by a value': ['if (require.main === module === false) process.exit(1);'],
  'the denial of it by a call': ['if (not(require.main === module)) process.exit(1);'],
  'the denial of it by the name of a call': ['if (isNotMain(import.meta.url)) process.exit(1);'],
  'a call that names the file by what it is': ['if (mainScript(import.meta.url)) process.exit(1);'],
  'what kind of file it is': ['if (isModule(import.meta.url)) process.exit(1);'],
  'what the main one does with it': ['if (isImportedByMain(import.meta.url)) process.exit(1);'],
  'two conditions, of which the last counts': ['if (import.meta.main && a, b) process.exit(1);'],
  'a path beside itself': ['if (import.meta.url === pathToFileURL(import.meta.filename).href) process.exit(1);'],
  'what was started beside another file': ['if (process.argv[1] === RUNNER) process.exit(1);'],
  'the folder of both': ['if (dirname(process.argv[1]) === dirname(import.meta.filename)) process.exit(1);'],
  'what else a call tells of its path': ['if (existsSync(import.meta.filename)) process.exit(1);'],
  'a call that asks something else': ['if (isDirectory(import.meta.url)) process.exit(1);'],
  'a call that gives a part of it': ['if (mainOf(import.meta.url)) process.exit(1);'],
  'a text that says it': ["if (HOW === 'require . main === module') process.exit(1);"],
  'a line that returns there, before one that ends all': ['async function boot(more) {', '  if (require.main === module) return main();', `  ${EXIT}`, '}'],
  'a line that throws there': ['async function boot(more) {', "  if (require.main === module) throw new Error('no');", `  if (process.env.OFF) ${EXIT}`, '  return await spawned(more);', '}'],
  'a block that returns there': ['async function boot(more) {', ...block('  if (require.main === module)', '  return main();'), `  ${EXIT}`, '}'],
  'a function behind it that is called at once': [...block('if (require.main === module)', 'main();'), '(async () => {', `  ${EXIT}`, '})();'],
  'a list behind it': [...block('if (require.main === module)', 'main();'), '[1, 2].forEach((one) => {', `  ${EXIT}`, '});'],
  'a loop behind it': [...block('if (require.main === module)', 'main();'), 'while (n < 3) {', `  ${EXIT}`, '}'],
  'a loop behind a line of it': ['if (require.main === module) main()', 'while (n < 3) {', `  ${EXIT}`, '}'],
  'what stands behind a block of a line': ['if (require.main === module) try {', '  main();', '} catch {', '  tells(1);', '}', '(async () => {', `  ${EXIT}`, '})();'],
  'what stands behind a bare return': ['async function boot(more) {', '  if (require.main === module) return', '  (async () => {', `    ${EXIT}`, '  })();', '}'],
  'the other branch of a line': ['async function boot(more) {', `  if (require.main === module) return main(); else ${EXIT}`, '}'],
  'the function that is called': ['async function boot(more) {', `  if (process.env.OFF) ${EXIT}`, '  return await spawned(more);', '}'],
};

for (const [how, [was, is]] of Object.entries(SETS_UP)) {
  test(`a step behind a set-up that is done ${how} is not lost by what a script does where it is started by itself`, () => {
    for (const [name, rows] of Object.entries(STARTED)) assert.equal(toldOf(rows, was, is), TOLD, name);
  });
  test(`a step behind a set-up that is done ${how} is held where that may end the test`, () => {
    for (const [name, rows] of Object.entries(ENDS)) assert.equal(toldOf(rows, was, is), 'held', name);
  });
}

test('a file that a run of the tests may be started with may end them there: that of the test, one with a test of its own, and one that takes a file with tests', () => {
  const own = (row) => ['async function begins(more) {', `  ${row}`, '  return await start(more);', '}'];
  const told = (row) => toldOf([], ["const t = await begins({ warm: '2' });"], ['const t = await begins({ ...warmed(2) });'], own(row));
  assert.equal(told('counts(1);'), TOLD);
  assert.equal(told('if (require.main === module) process.exit(1);'), 'held');
  assert.equal(told('if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(1);'), 'held');
  const ends = 'if (require.main === module) process.exit(1);';
  const lane = (...rows) => toldOf(rows, ...SETS_UP['with another value']);
  const looks = ['async function looks(t) {', `  ${WAIT}`, '}', "process.on('exit', () => { tells(1); });", "yargs().describe('file', 'Loads', () => {});", "PATTERN.test('own', 'other');", 'function sails(name, run) { test(name, run); }', "function needs() { test.skip(!process.env.APP, 'needs the app'); }"];
  const names = [`const READ = ['./${path.posix.basename(JS)}'];`, `spawnSync('node', ['--test', './${path.posix.basename(JS)}']);`];
  for (const rows of [["require('./other.cjs');", ends], [...looks, ends], [...names, ends]]) assert.equal(lane(...rows), TOLD, rows[0]);
  const byName = (name) => { const file = beside(name); return toldOf([`require('./${name}');`, ends], ...SETS_UP['with another value'], [], { [file]: ["const { test: check } = require('node:test');", "check('sails', () => { sails(1); });"] }); };
  assert.deepEqual(['cases.test.cjs', 'cases.cjs', 'tests/cases.cjs'].map(byName), ['held', TOLD, TOLD]);
  for (const rows of [["test('sails', () => { sails(1); });", ends], [`require('./${path.posix.basename(JS)}');`, ends], [`function all() { require('./${path.posix.basename(JS)}'); }`, ends], [`import './${path.posix.basename(JS)}';`, ends], [`import { a } from './${path.posix.basename(JS)}';`, ends], [`async function all() { await import('./${path.posix.basename(JS)}'); }`, ends], block('if (require.main === module)', `require('./${path.posix.basename(JS)}');`, EXIT)]) assert.equal(lane(...rows), 'held', rows[0]);
});

test('what a script does where it is started by itself still counts for what a test under a skip leads to and for the read of an answer', () => {
  const read = (started) => {
    const lane = ['async function shows(t) {', `  ${WAIT}`, '}', 'async function boot(more) {', '  return await spawned(more);', '}', started, 'module.exports = { boot };'];
    const head = ["const { boot } = require('./lane.cjs');", "test('plain', () => { plain(); });"];
    const [lib, skipped] = [{ [beside('lane.cjs')]: lane }, over("test.skip('the Dutch list', async ()", 'await boot(1);')];
    const ships = (...steps) => over("test('ships', async ()", ...steps, 'rests(1);');
    const { off, guarded } = answeredOver({
      main: { [JS]: [...head, ...skipped], ...lib },
      start: { [JS]: [...head, ...over("test('sinks', ()", 'sinks(1);', 'counts(3);'), ...ships(WAIT)], ...lib },
      now: { [JS]: [...head, ...ships(), ...skipped], ...lib },
      helps: (file) => file === beside('lane.cjs'),
    }, [[`${JS}: the Dutch list`, 'each was held']]);
    assert.deepEqual(off, []);
    return guarded[0].answer;
  };
  const [one, other] = ['if (require.main === module) shows(1);', 'if (require.main === module) shows(2);'].map(read);
  assert.deepEqual(one.gone.map(({ title, step, at }) => [title, step, at]), [['sinks', undefined, undefined], ['ships', TOLD, { file: beside('lane.cjs'), line: 2 }]]);
  assert.notEqual(one.read, other.read);
});
