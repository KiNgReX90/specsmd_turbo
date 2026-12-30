'use strict';

// A test put back under the base's skip beside tests that drive a harness (run-test-went.cjs), on an item over a whole suite, as
// verify-item reads it, and on one of a few files: said in other words is not muted, nor is what a harness that says more or a loop
// over a table runs as it did, and one step that goes under the skip is.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture, git, write } = require('./run-attribution-fixture.cjs');
const { baseTree, fold, onBase } = require('./run-fold-fixture.cjs');
const { offOver } = require('./run-test-changes-fixture.cjs');
const suite = require('./run-test-went-fixture.cjs');

const text = (rows) => `${rows.join('\n')}\n`;

/** An intent where item `a` is at work on the whole suite: its base folded in since, and nothing of it in the tree. */
function atWork(t) {
  const f = fixture(t, { a: { editable: ['tests/'], check: 'node -e "0"' }, b: { editable: ['web/'] } });
  const put = (files) => { for (const [file, rows] of Object.entries(files)) f.write(file, text(rows)); return Object.keys(files); };
  const land = (files, ...trailers) => {
    f.git('add', ...put(files));
    f.git('commit', '-qm', 'an item landed', ...(trailers.length > 0 ? ['-m', trailers.join('\n')] : []));
  };
  const onMain = (files) => {
    for (const [file, rows] of Object.entries(files)) write(baseTree(f), file, text(rows));
    onBase(f, 'add', '-A');
    onBase(f, 'commit', '-qm', 'the base moved');
    fold(f);
  };
  onMain(suite.base());
  land(suite.start());
  const dispatch = f.start('--item', 'a');
  land(suite.others(), 'Item: c', 'Item: d', 'Item: e');
  onMain(suite.later());
  return { dispatch, f, land, onMain, put };
}

test('an item over a whole suite puts a test back that drives the same harness, before it lands and after the base moved on', (t) => {
  const { dispatch, f, land, onMain, put } = atWork(t);
  f.accepted(dispatch, put(suite.now()));
  const first = f.verify('a');
  assert.deepEqual(first.data?.tests_changed?.switched_off, [], first.out);
  assert.equal(first.code, 0, first.out);
  assert.deepEqual(first.data.tests_changed.guarded.map(({ file, was }) => [file, was]), [[suite.FIRST, "test.skip('the answering case is sent', async () => {"]]);

  // Four files more, all of it committed, and the base folded in again.
  land(suite.now(), 'Item: a');
  onMain({ 'tests/last.test.js': ["test('the last', () => { last(); });"] });
  const fix = f.start('--item', 'a');
  f.accepted(fix, put(Object.fromEntries(['one', 'two', 'three', 'four'].map((name) => [`tests/lib/${name}.js`, [`module.exports = '${name}';`]]))));
  const second = f.verify('a');
  assert.deepEqual(second.data?.tests_changed?.switched_off, [], second.out);
  assert.equal(second.code, 0, second.out);
});

test('that item stops once one step of a running test goes under the skip there, and says which', (t) => {
  const { dispatch, f, put } = atWork(t);
  const page = suite.pageOf(3);
  const step = "await wait(page, 'The shop 3-4');";
  const left = suite.now();
  const without = left[page].filter((row) => row.trim() !== step);
  assert.equal(without.length, left[page].length - 1);
  let told = '';
  for (const [what, under, call] of [['in its very words', step, dispatch], ['in other words', "await wait(page, 'The answer');"]]) {
    f.accepted(call ?? f.start('--item', 'a'), put({ ...suite.now(under), [page]: without }));
    const { code, out, data } = f.verify('a');
    assert.equal(code, 2, `${what}: ${out}`);
    const [{ file, gone, more, ...line }, ...others] = data.tests_changed.switched_off;
    assert.deepEqual([file, others, more], [suite.FIRST, [], undefined], what);
    const { step: said, at, of } = gone[0];
    assert.deepEqual([said, of], ["wait ( page , 'Shop 3-4' )", 'page 3 does 4 as asked'], what);
    for (const one of gone) assert.match(f.git('show', `${one.commit}:${one.file}`).split('\n')[one.line - 1], new RegExp(`^test\\('${one.title}'`), what);
    assert.deepEqual(gone.map(({ line: stood, commit, ...one }) => one), [[suite.SETUP, suite.NAMED[0]], [suite.SETUP, suite.NAMED[1]], [suite.MARKS, 'a tone is pinned on its tile']].map(([path, title]) => ({ file: path, title, by: 'step', step: said, at, of })), what);
    told = `switched off: ${file}:${line.line}: ${line.text}\n  gone: ${suite.SETUP}:${gone[0].line} in commit ${gone[0].commit.slice(0, 12)}: "${suite.NAMED[0]}": a step of "${of}", "${said}" came back at ${at.file}:${at.line}\n`;
  }
  const { out } = f.human('verify-item', 'a', '--tree', f.root);
  assert.ok(out.includes(told), out);
});

const [DESK, LIST, HELP] = ['web/desk.test.js', 'web/list.test.js', 'web/helpers.js'];
const PLAIN = "test('plain', () => { plain(); });";
const [HELD, BACK] = [["test.skip('the Dutch list', async () => { read(); });"], ["test.skip('the Dutch list', async () => {", "  const page = await opens('list');", "  await page.click('Answer');", '});']];
/** What is said of an item that finds `start` in a file of tests, leaves `now` there and puts `back` in another, each commit `since` of `[rows, ...trailers]`, with `more` files of its own, which stood as `was` where they stood. */
const saidOf = ({ start, now, since = [], back = BACK, more = {}, was = {} }) => {
  const held = (rows, under, others) => ({ [DESK]: rows, [LIST]: [PLAIN, ...under], [HELP]: HELPERS, ...others });
  const { off, said } = offOver({ main: held(now, HELD), start: held(start, [], was), since: since.map(([rows, ...trailers]) => [held(rows, [], was), ...trailers]), now: held(now, back, more) });
  assert.equal(off.length > 0, said.length > 0);
  return said;
};

const SCANS = '\tconst steps={...desk.steps,scan:async(_,folder,options)=>{scans.push([folder,options])}}})';
const SCRIPTED = ['function openDesk(){t={driver:{execute(){}}}}test(context=>{const desk=openDesk', SCANS];
const scripted = (harness) => [harness, "test('scans one and sends nothing',context=>{const desk=openDesk()", SCANS];
for (const [what, harness, stops] of [
  ['says more', 'function openDesk(){(script=[])(()=>{});t={driver:{execute(){}}}}(async=>{([].filter(includes()))})', false],
  ['may hand it back sooner', 'function openDesk(){if(!till)return;(script=[])(()=>{});t={driver:{execute(){}}}}(async=>{([].filter(includes()))})', true],
  ['hands it back where a value is so', 'function openDesk(){(script=[])(()=>{});if(till){t={driver:{execute(){}}}}}(async=>{([].filter(includes()))})', true],
]) {
  test(`a renamed test in few words opens with a function that ${what}`, () => {
    const said = saidOf({ start: SCRIPTED, now: scripted(harness), back: ["test.skip('the Dutch list', async () => { await nothing(); });"] });
    assert.equal(said.length > 0, stops, said.join('\n'));
    if (stops) assert.match(said[1], /^ {2}gone: web\/desk\.test\.js:1 in commit [0-9a-f]{12}: a test with no plain title, written "context=>\{.*\.\.\.": its step "/);
  });
}

const HELPERS = ['async function runCase(steps, name) {', '  for (const step of Object.values(steps)) await step(name);', '}', 'const settle = (log) => log.length;', 'module.exports = { runCase, settle };'];
const TAKES = ["const assert = require('node:assert/strict');", "const { runCase, settle } = require('./helpers');"];
/** The harness, with other rows for its `head`, for its `log`, before what it makes, for that, behind it and for what it hands back. */
const harness = ({ head = 'function openDesk(script = []) {', log = ['  const log = [];'], first = [], close = 'close: () => settle(log),', session = ['  const session = {', '    log,', '    send: (one) => { log.push(one); },', `    ${close}`, '  };'], more = [], back = ['  return { session, log };'], tail = '}' } = {}) => [head, ...log, ...first, ...session, ...more, ...back, tail];
/** The test that scans a folder and the one that owns its product, by the names `titles`, with other rows for how they call the harness, before their steps, for those and for the `last` ones. */
const scans = (title, { call = 'test', open = 'openDesk()', first = [], spread = ['...desk.session,'], as = '', does = ['scans.push([folder, options]);'], beside = [], last = [] } = {}) => [`${call}('${title}', async () => {`, '  const scans = [];', `  const desk = ${open};`, ...first,
  '  const steps = {', ...spread.map((row) => `    ${row}`), `    scan: ${as}async (_, folder, options) => {`, ...does.map((row) => `      ${row}`), "      return 'done';", '    },', ...beside.map((row) => `    ${row}`), '  };',
  "  await runCase(steps, 'scan');", "  assert.deepEqual(scans, [['shop', { deep: true }]]);", ...last, '});'];
const owns = (title, { open = "openDesk(['list'])", lang = "document.documentElement.lang = 'nl';", last = [] } = {}) => [`test('${title}', async () => {`, `  const desk = ${open};`, `  await runCase({ ...desk.session, open: () => { ${lang} } });`, '  assert.equal(desk.log.length, 1);', ...last, '});'];
const MORE = '  counts(desk.log);';
/** An item that renames both, says more in each, and leaves the harness as `made` says. `one` and `two` are other rows of theirs, of `one.start` those it found. */
const renamed = (made, one = {}, two = {}, { start = {}, found = {}, ...rest } = {}) => ({
  start: [...TAKES, ...harness(start), ...scans('case 12 scans a folder', found), ...owns('case 13 owns its product', found.open ? { open: found.open } : {}), PLAIN],
  now: [...TAKES, ...harness(made), ...scans('the folder scan reads one project', { ...one, last: [...(one.last || []), MORE] }), ...owns('the desk owns its product', { ...two, last: [MORE] }), PLAIN], ...rest,
});
const ROW = { more: ["  log.unshift('opened');"] };
const [ARROW, WAITED] = [{ head: 'const openDesk = (script = []) => {', tail: '};' }, { head: 'async function openDesk(script = []) {' }];
/** What it makes with a field that holds a value, and with a name that may be given another. */
const FLAG = { session: ['  const session = {', '    log,', '    open: false,', '    send: (one) => { log.push(one); },', '  };'] };
const LET = { session: ['  let session = {', '    log,', '    send: (one) => { log.push(one); },', '  };'] };
const LOOP = ['  for (const line of desk.log) {', '    pins(line);', '  }'];
const SHORT = { does: ['scans.push(folder);'] };
const TILES = LOOP.map((row) => row.replace('(line)', '(line, tile)'));
/** A loop over what a function that the test makes itself hands back. */
const LOCAL = (given, back) => [`  const linesOf = (${given}) => ${back};`, '  for (const line of linesOf(desk.log)) {', '    pins(line);', '  }'];
/** The same with the harness in a file of its own, which hands `names` on. */
const far = ({ start, now, ...item }, names = 'openDesk') => {
  const kit = (rows) => ({ 'web/kit.js': ["const { settle } = require('./helpers');", ...rows.slice(TAKES.length, rows.indexOf('}') + 1), `module.exports = { ${names} };`] });
  const rest = (rows) => [...TAKES, `const { ${names} } = require('./kit');`, ...rows.slice(rows.indexOf('}') + 1)];
  return { start: rest(start), now: rest(now), was: kit(start), more: kit(now), ...item };
};
/** The same with a row more under all tests. */
const below = (row, item) => ({ ...item, now: [...item.now, row] });
const OTHER = 'openDesk = () => ({ session: {}, log: [1] });';
const file = (rows, item) => ({ ...item, now: [...item.now.slice(0, 2), ...rows, ...item.now.slice(2)] });
/** The harness `made` where it was `start`, in a file that gave those `rows` as well then, and in one of its own. */
const since = (start, made, rows = [], ...tests) => ((item) => ({ ...file(rows, item), start: [...item.start.slice(0, 2), ...rows, ...item.start.slice(2)] }))(renamed({ ...start, ...made }, tests[0], {}, { start, found: tests[0] }));
const apart = (...all) => far(since(...all));
const SERVER = { first: ['  const server = starts(1);', '  counts(server);'] };
const served = (...rows) => apart(SERVER, { first: [...rows, '  counts(server);'] });
/** One that says the time, with what fixes that, and what mocks a field of what it is given and of what it makes. */
const [CLOCK, FIXED] = [{ first: ['  const at = Date.now();', '  counts(at);'] }, "  vi.spyOn(Date, 'now').mockReturnValue(5);"];
const [LOADS, MOCKED] = ["  vi.spyOn(options, 'load').mockReturnValue(1);", "  vi.spyOn(session, 'send').mockReturnValue(1);"];
/** One that is given options and does those `rows` with them, and what it gives them where they have none. */
const lacking = (rows, given) => [{ head: 'function openDesk(options = {}) {', more: [rows].flat() }, { first: [`  options = { ${given}, ...options };`] }];
/** One that keeps its log in the file, and one that opens with no timer. */
const [KEPT, TIMED] = [{ log: [] }, { session: ['  const session = {', '    log, timer: null,', '    send: (one) => { log.push(one); },', '  };'] }];

for (const [what, item] of [
  ['says a row more', renamed(ROW)],
  ['says a row more of what it is given', renamed({ more: ['  if (script.length > 0) script[0](log);'] })],
  ['makes one thing more', renamed({ session: ['  const session = {', '    log,', "    open: () => log.push('open'),", '    send: (one) => { log.push(one); },', '    close: () => settle(log),', '  };'] })],
  ['hands one thing more back', renamed({ back: ['  return { session, log, script };'] })],
  ['is given one thing more', renamed({ ...ROW, head: "function openDesk(script = [], shop = 'one') {" })],
  ['is waited for', renamed({ ...ROW, ...WAITED }, { open: 'await openDesk()' }, { open: 'await openDesk()' }, { start: WAITED, found: { open: 'await openDesk()' } })],
  ['is an arrow', renamed({ ...ROW, ...ARROW }, {}, {}, { start: ARROW })],
  ['calls one more of its file', file(['function fills(log) {', "  log.unshift('opened');", '}', "const DONE = { send: 'done' };"], renamed({ more: ['  fills(log, DONE.send);'] }))],
  ['calls one more of another file', file(["const { settleAll } = require('./more');"], renamed({ more: ['  settleAll(log);'] }, {}, {}, { more: { 'web/more.js': ['const settleAll = (log) => log.map((one) => one.done);', 'module.exports = { settleAll };'] } }))],
  ['is a loop asked of', renamed(ROW, { last: LOOP }, {}, { found: { last: LOOP } })],
  ['is a loop asked of, and is given one thing more', renamed({ head: "function openDesk(script = [], shop = 'one') {" }, { last: LOOP }, {}, { found: { last: LOOP } })],
  ['is given another script', renamed(ROW, { open: "openDesk(['scan'])" }, { open: "openDesk(['list', 'more'])" })],
  ['is taken more of', renamed(ROW, { open: 'openDesk()', first: ['  const { log } = desk;'] })],
  ['is handed on with one step more', renamed(ROW, { spread: ['...desk.session,', "open: () => desk.log.push('open'),"] })],
  ['is handed on with a step that does more', renamed(ROW, { does: ['scans.push([folder, options]);', "desk.log.push('scan');"] })],
  ['is handed on with one step more, and the test put back hands on what it did', renamed(ROW, { ...SHORT, spread: ['...desk.session,', 'on: till,'] }, {}, { found: SHORT, back: scans('the Dutch list', { ...SHORT, call: 'test.skip' }).filter((row) => !/runCase|assert/.test(row)) })],
  ['says a row more, and a name of a step that is gone stands in one that stays', renamed(ROW, { last: TILES }, {}, { found: { last: [...TILES, '  settles(tile);'] }, back: ["test.skip('the Dutch list', async () => {", '  shows(tile);', '});'] })],
  ['steps over a field as it did', renamed({ more: ['  session.send = stub;', "  log.unshift('opened');"] }, {}, {}, { start: { more: ['  session.send = stub;'] } })],
  ['stands above one that is another further down', below('closeDesk = () => settle([]);', renamed(ROW))],
  ['is another further down as it was', ((item) => ({ ...below(OTHER, item), start: [...item.start, OTHER] }))(renamed({}))],
  ['sets one field more', renamed({ more: ["  session.open = () => log.push('open');"] })],
  ['sets a field that holds a value', renamed({ ...FLAG, more: ['  session.open = true;'] }, {}, {}, { start: FLAG })],
  ['counts for each of its fields', renamed({ more: ['  const seen = {};', '  for (const key of Object.keys(session)) seen[key] = 0;'] })],
  ['can be set back by one who calls that', renamed({ more: ['  const again = () => { session.send = settle; };'], back: ['  return { session, log, again };'] })],
  ['stands in another file and puts one field more over it', far(renamed({ more: ["  Object.assign(session, { open: () => log.push('open') });"] }))],
  ['stands in another file and makes a name before it gives it what it did', served('  let server;', '  server = starts(1);')],
  ['stands in another file and makes a name of a kind before it gives it what it did', apart({ first: ['  const server: Server = starts(1);', '  counts(server);'] }, { first: ['  let server: Server | null = null;', '  server = starts(1);', '  counts(server);'] })],
  ['opens with a new list', since(KEPT, { log: ['  log = [];'] }, ['let log = [];'])],
  ['stands in another file and opens with a new list', apart(KEPT, { log: ['  log = [];'] }, ['let log = [];'])],
  ['stands in another file and opens with a new map', apart({ more: ['  seen.set(1, log);'] }, { first: ['  seen = new Map();'] }, ['let seen: Map<number, string> = new Map();'])],
  ['stands in another file and opens with nothing by a name', apart({ more: ['  last = log;', '  counts(last);'] }, { first: ['  last = null;'] }, ['let last = null;'])],
  ['stands in another file and gives what it is not given', apart({}, { first: ['  if (!script) script = [];'] })],
  ['stands in another file and gives what it is not given in a block', apart({ head: 'function openDesk(script?: Step[]) {', more: ['  for (const step of script) step(log);'] }, { first: ['  if (!script) {', '    script = [];', '  }'] })],
  ['stands in another file and asks once more for what it gives where that is not given', apart({ first: ['  if (!script) script = [];'] }, { more: ['  if (!script) settle(log);'] })],
  ['stands in another file and has a value for what it is not told', apart({ head: 'function openDesk(options = {}) {', more: ['  counts(options.deep);'] }, { first: ['  options = { deep: true, ...options };'] })],
  ['stands in another file and fills a field that held nothing', apart(TIMED, { more: ['  session.timer = setTimeout(settle, 5);'] })],
  ['stands in another file and fills a field that held nothing and that it stops on close', apart({ session: ['  const session = {', '    log, timer: null,', '    send: (one) => { log.push(one); },', '    close: () => { clearTimeout(session.timer); },', '  };'] }, { more: ['  session.timer = setTimeout(settle, 5);'] })],
  ['stands in another file and fills two that held nothing', apart({ session: TIMED.session.map((row) => row.replace('timer: null', 'timer: null, done: undefined')) }, { more: ['  session.timer = setTimeout(settle, 5);', '  session.done = () => settle(log);'] })],
  ['is looked at by a spy', renamed({ more: ["  vi.spyOn(session, 'send');", "  mock.method(session, 'send');"] })],
  ['stands in another file and is looked at by a spy', far(renamed({ more: ["  vi.spyOn(session, 'send');", "  mock.method(session, 'send');"] }))],
  ['fixes the clock', since(CLOCK, { first: [FIXED, ...CLOCK.first] })],
  ['stands in another file and fixes the clock', apart(CLOCK, { first: [FIXED, ...CLOCK.first] })],
  ['stands in another file and fixes the clock by a mock of node', apart(CLOCK, { first: ["  mock.method(Date, 'now', () => 5);", ...CLOCK.first] })],
  ['silences the console', since({ first: ["  console.warn('opens');"] }, { first: ["  vi.spyOn(console, 'warn').mockImplementation(() => {});", "  console.warn('opens');"] })],
  ['stands in another file and mocks once more what it mocked of what it is given', apart({ head: 'function openDesk(options = {}) {', first: [LOADS, '  counts(options.load());'] }, { first: [LOADS, '  counts(options.load());', LOADS] })],
  ['makes a function that may mock a field', renamed({ more: ["  const quiets = () => vi.spyOn(session, 'send').mockReturnValue(1);"], back: ['  return { session, log, quiets };'] })],
  ['stands in another file and gives a name more than it held', far(renamed({ ...LET, more: ['  session = { ...session, open: settle };'] }, {}, {}, { start: LET }))],
]) test(`a renamed test runs as it did where its harness ${what}`, () => assert.deepEqual(saidOf(item), []));

const SCAN = /"scans \. push \( \[ folder , options \] \)" (?:came back at|runs no more)/;
for (const [what, item, told = SCAN] of [
  ['may end sooner', renamed({ first: ['  if (!script.length) return { session: {}, log };'] })],
  ['may throw', renamed({ first: ["  if (!till) throw new Error('no till');"] })],
  ['hands it back in a condition', renamed({ back: ['  if (till) {', '    return { session, log };', '  }'] })],
  ['hands one of two things back', renamed({ back: ['  return till ? { session, log } : { session: {}, log };'] })],
  ['makes nothing of it', renamed({ session: ['  const session = { };'] })],
  ['hands another over it', renamed({ back: ['  return { session, log, ...stub };'] })],
  ['hands two back by one name', renamed({ back: ['  return { session, log, session: stub };'] })],
  ['has another value where it is given none', renamed({ ...ROW, head: 'function openDesk(script = null) {' })],
  ['is given less', renamed({ ...ROW, head: 'function openDesk() {' })],
  ['calls what is seen nowhere', renamed({ more: ['  needsTill(session);'] })],
  ['calls one more that may throw', file(['function fills(log) {', "  if (!till) throw new Error('no till');", '}'], renamed({ more: ['  fills(log);'] }))],
  ['is another', file(['function stubDesk() {', '  return { session: {}, log: [1] };', '}'], renamed(ROW, { open: 'stubDesk()' }))],
  ['is one of two', renamed(ROW, { open: 'till ? openDesk() : stub()' }), /"openDesk \( \)" came back at/],
  ['is handed to another', renamed(ROW, { open: 'stub(openDesk())' })],
  ['steps over a field', renamed({ more: ['  session.send = () => {};'] })],
  ['steps over a field with a named one', renamed({ more: ['  session.send = stub;'] })],
  ['steps over a field in brackets', renamed({ more: ["  session['send'] = stub;"] })],
  ['steps over a field of a field', renamed({ more: ['  session.log.push = stub;'] })],
  ['steps over a field where a value is so', renamed({ more: ['  if (!script.length) session.send = stub;'] })],
  ['steps over a field with what a call gives', renamed({ more: ['  session.send = settle(log);'] })],
  ['steps over a field and keeps what stood there for nobody', renamed({ more: ['  const { send } = session;', '  session.send = stub;'] })],
  ['puts another over it', renamed({ more: ['  Object.assign(session, stub);'] })],
  ['puts a field over it', renamed({ more: ['  Object.assign(session, { send: () => {} });'] })],
  ['gives a field another value', renamed({ more: ["  Object.defineProperty(session, 'send', { value: stub });"] })],
  ['gives fields other values', renamed({ more: ['  Object.defineProperties(session, { send: { value: stub } });'] })],
  ['steps over a field where something fails', renamed({ more: ['  try {', '    settle(log);', '  } catch (error) {', '    session.send = stub;', '  }'] })],
  ['steps over a field twice, where it did once', renamed({ more: ['  session.send = stub;', '  settle(log);', '  session.send = stub;'] }, {}, {}, { start: { more: ['  session.send = stub;'] } })],
  ['takes a field away', renamed({ more: ['  delete session.send;'] })],
  ['takes a field in brackets away', renamed({ more: ["  delete session['send'];"] })],
  ['steps over each field', renamed({ more: ['  for (const key of Object.keys(session)) session[key] = stub;'] })],
  ['steps over each field in a block', renamed({ more: ['  for (const key in session) {', '    session[key] = stub;', '  }'] })],
  ['steps over each field in a list', renamed({ more: ['  Object.keys(session).forEach((key) => {', '    session[key] = stub;', '  });'] })],
  ['steps over the fields it lists', renamed({ more: ["  for (const key of ['send', 'close']) session[key] = stub;"] })],
  ['is given another by its name', renamed({ ...LET, more: ['  session = stub;'] }, {}, {}, { start: LET })],
  ['is given the same by its name with another field', renamed({ ...LET, more: ['  session = { ...session, send: stub };'] }, {}, {}, { start: LET })],
  ['hands two back by one name, one in quotes', renamed({ back: ["  return { session, log, 'session': stub };"] })],
  ['hands two back by one name, one that is worked out', renamed({ back: ['  return { session, log, get session() { return stub; } };'] })],
  ['holds two by one name, one in quotes', renamed({ session: ['  const session = {', '    log,', '    send: (one) => { log.push(one); },', '    close: () => settle(log),', "    'send': stub,", '  };'] })],
  ['holds two by one name, one that waits', renamed({ session: ['  const session = {', '    log,', '    send: (one) => { log.push(one); },', '    close: () => settle(log),', '    async send() {},', '  };'] })],
  ['stands in another file and steps over a field', far(renamed({ more: ['  session.send = stub;'] }))],
  ['mocks a field', renamed({ more: ["  vi.spyOn(session, 'send').mockImplementation(() => {});"] })],
  ['stands in another file and mocks a field', far(renamed({ more: ["  vi.spyOn(session, 'send').mockImplementation(() => {});"] }))],
  ['stands in another file and mocks a field for what it hands back', far(renamed({ more: ["  const spy = vi.spyOn(session, 'send').mockReturnValue(1);"] }))],
  ['stands in another file and mocks a field where a value is so', far(renamed({ more: ["  if (!script.length) t.mock.method(session, 'send', () => {});"] }))],
  ['stands in another file and mocks what it is given', apart({ head: 'function openDesk(options = {}) {', first: ['  counts(options.load());'] }, { first: [LOADS, '  counts(options.load());'] })],
  ['mocks a field beside the clock', since(CLOCK, { first: [FIXED, ...CLOCK.first], more: [MOCKED] })],
  ['stands in another file and mocks a field again and another', apart({ more: [MOCKED] }, { more: [MOCKED, MOCKED, "  vi.spyOn(session, 'close').mockReturnValue(1);"] })],
  ['stands in another file and stubs a field', far(renamed({ more: ["  sinon.stub(session, 'send');"] }))],
  ['steps over a check', renamed({ more: ['  assert.deepEqual = stub;'] })],
  ['puts another over the checks', renamed({ more: ['  Object.assign(assert, stub);'] })],
  ['mocks a check', renamed({ more: ["  mock.method(assert, 'deepEqual', () => {});"] })],
  ['stands in another file and skips where it can', apart({ head: 'function openDesk(script = [], context) {' }, { first: ['  context?.skip?.();'] })],
  ['stands in another file and makes a name before it gives it two things', apart({}, { session: ['  let session;', ...LET.session.map((row) => row.replace('let ', '')), '  session = stub;'] })],
  ['stands in another file and makes a name before it gives it another thing', served('  let server;', '  server = settle(starts(1));')],
  ['stands in another file and gives a name what it did and then nothing', served('  let server;', '  server = starts(1);', '  server = null;')],
  ['stands in another file and gives a name what it did twice', served('  let server = starts(1);', '  server = starts(1);')],
  ['stands in another file and gives a name what it did, and another thing where a value is so', served('  let server;', '  server = starts(1);', '  if (till) server = stub;')],
  ['steps over all that checks', renamed({ more: ['  expect = stub;'] })],
  ['stands in another file and is given the same by its name with another field', apart(LET, { more: ['  session = { ...session, send: stub };'] })],
  ['stands in another file and is given the same by its name with another over it', apart(LET, { more: ['  session = { ...session, ...stub };'] })],
  ['stands in another file and has another value over what it is told', apart({ head: 'function openDesk(options = {}) {', more: ['  counts(options.deep);'] }, { first: ['  options = { ...options, deep: stub };'] })],
  ['has a value for what it is not told that turns a check off', since(...lacking('  if (!options.quiet) settle(log);', 'quiet: true'))],
  ['stands in another file and has a value for what it is not told that turns a check off', apart(...lacking('  if (!options.quiet) settle(log);', 'quiet: true'))],
  ['stands in another file and has a value for what it is not told that turns checks in a block off', apart(...lacking(['  if (!options.quiet) {', '    settle(log);', '  }'], 'quiet: true'))],
  ['stands in another file and has another for a check it is not told', apart(...lacking('  (options.check ?? settle)(log);', 'check: stub'))],
  ['stands in another file and has a value for what it is not told that it asks for by another name', apart(...lacking(['  const still = options.quiet;', '  if (!still) settle(log);'], 'quiet: true'))],
  ['stands in another file and has a value for what it is not told that a function of the file asks for', apart(...lacking(['  still = options.quiet;', '  closes(log);'], 'quiet: true'), ['let still = null;', 'const closes = (log) => { if (!still) settle(log); };'])],
  ['stands in another file and has a value for what it is not told that it picks a case by', apart(...lacking(['  switch (options.mode) {', '    case 1: break;', '    default: settle(log);', '  }'], 'mode: 1'))],
  ['stands in another file and empties its checks once they came', apart({ more: ['  checks.push(settle);', '  for (const check of checks) check(log);'] }, { more: ['  checks.push(settle);', '  checks = [];', '  for (const check of checks) check(log);'] }, ['let checks = [];'])],
  ['stands in another file and empties its checks before they run', apart({ more: ['  for (const check of checks) check(log);'] }, { first: ['  checks = [];'] }, ['let checks = [settle];'])],
  ['stands in another file and empties what it ran through the last time', apart({ more: ['  for (const line of lines) settle(line);', '  lines.push(log);'] }, { first: ['  lines = [];'] }, ['let lines = [];'])],
  ['stands in another file and empties what it is given', apart({ more: ['  for (const check of script) check(log);'] }, { first: ['  script = [];'] })],
  ['stands in another file and empties what it is given in the other case', apart({ more: ['  for (const check of script) check(log);'] }, { first: ['  if (!script) {', '    settle([]);', '  } else {', '    script = [];', '  }'] })],
  ['stands in another file and empties what it is given, which it waits for', apart({ first: ['  if (!script) return null;'], more: ['  for (const check of script) check(log);'] }, { first: ['  if (!script) return null;', '  script = [];'] })],
  ['stands in another file and gives what it is not given, and asks for that', apart({ head: 'function openDesk(script = [], on = false) {', more: ['  if (!on) settle(log);'] }, { first: ['  if (!on) on = stub;'] })],
  ['stands in another file and forgets what it asks for the next time', apart({ more: ['  last && settle(last);', '  last = log;'] }, { first: ['  last = null;'] }, ['let last = null;'])],
  ['stands in another file and makes a check of the file do nothing', apart({ more: ['  check(log);'] }, { first: ['  check = (lines) => {};'] }, ['let check = (lines) => { settle(lines); };'])],
  ['stands in another file and lists what it ran through the last time anew', apart({ more: ['  lines.forEach((line) => settle(line));', '  lines.push(log);'] }, { first: ['  lines = [];'] }, ['let lines = [];'])],
  ['stands in another file and opens with a new list twice', apart({ more: ['  lines.push(log);', '  settle(lines);'] }, { first: ['  lines = [];'], more: ['  lines.push(log);', '  lines = [];', '  settle(lines);'] }, ['let lines = [];'])],
  ['stands in another file and fills a field that it asks for', apart({ ...TIMED, more: ['  session.timer ? log.push(one) : settle(log);'] }, { more: ['  session.timer = stub;', '  session.timer ? log.push(one) : settle(log);'] })],
  ['stands in another file and fills a field that it asks for by another name', apart({ ...TIMED, more: ['  const quiet = session.timer && till;', '  if (!quiet) settle(log);'] }, { more: ['  session.timer = stub;', '  const quiet = session.timer && till;', '  if (!quiet) settle(log);'] })],
  ['stands in another file and steps over a field before and behind what fills it', apart({ ...TIMED, more: ['  session.timer = settle;'] }, { more: ['  session.timer = stub;', '  session.timer = settle;', '  session.timer = stub;'] })],
  ['stands in another file and steps over a field that a function filled', apart({ ...TIMED, more: ['  const opens = () => { session.timer = settle; };', '  opens();'] }, { more: ['  const opens = () => { session.timer = settle; };', '  opens();', '  session.timer = stub;'] })],
  ['stands in another file and empties what it is given before it fills that', apart({ more: ['  for (const check of script) check(log);'] }, { first: ['  script = 0;', '  if (!script) script = [];'] })],
  ['stands in another file and gives what it is not given, and asks for that beside another', apart({ head: 'function openDesk(script = [], on = false) {', more: ['  const quiet = till && on;', '  if (!quiet) settle(log);'] }, { first: ['  if (!on) on = stub;'] })],
  ['stands in another file and gives what it is not given, and checks where it was not', apart({ head: 'function openDesk(script = [], on = false) {', more: ['  if (on) log.push(on);', '  else settle(log);'] }, { first: ['  if (!on) on = stub;'] })],
  ['stands in another file and gives what it is not given, and then another thing', apart({ more: ['  for (const check of script) check(log);'] }, { first: ['  if (!script) script = [];', '  script = stub;'] })],
  ['stands in another file and gives what it is not given, and has another for that', apart({ more: ['  for (const check of script ?? [settle]) check(log);'] }, { first: ['  if (!script) script = [];'] })],
  ['stands in another file and makes a new list for each row', apart({ more: ['  for (const each of script) {', '    lines.push(each);', '  }', '  settle(lines);'] }, { more: ['  for (const each of script) {', '    lines = [];', '    lines.push(each);', '  }', '  settle(lines);'] }, ['let lines = [];'])],
  ['stands in another file and makes a new list behind a function that does', apart({ ...KEPT, first: ['  const again = () => { log = []; };', '  log.push(again);'] }, { first: ['  const again = () => { log = []; };', '  log.push(again);', '  log = [];'] }, ['let log = [];'])],
  ['stands in another file and opens with a new list where a function there tells of the old one', apart(KEPT, { log: ['  log = [];'] }, ['let log = [];', 'const linesOf = () => log;'])],
  ['stands in another file and opens with another list', apart(KEPT, { log: ['  log = [1];'] }, ['let log = [];'])],
  ['stands in another file and opens with a new list where the test has the old one', far(since(KEPT, { log: ['  log = [];'] }, ['let log = [];'], { last: ['  for (const line of log) pins(line);'] }), 'openDesk, log')],
  ['opens with a new list where the test asks the old one', since(KEPT, { log: ['  log = [];'] }, ['let log = [];'], { last: ['  for (const line of log) pins(line);'] })],
  ['stands in another file and opens with a new list where that holds the old one', apart({ log: [], session: ["  const session = { ...kept, close: () => settle(log) };"] }, { log: ['  log = [];'] }, ['let log = [];', 'const kept = { log, send: (one) => { log.push(one); } };'])],
  ['stands in another file and steps over a field beside one that held nothing', apart(TIMED, { more: ['  session.send = stub;'] })],
  ['stands in another file and steps over a field that it filled', apart({ ...TIMED, more: ['  session.timer = setTimeout(settle, 5);'] }, { more: ['  session.timer = setTimeout(settle, 5);', '  session.timer = stub;'] })],
  ['stands in another file and steps over a field that it filled by all', apart({ ...TIMED, more: ['  Object.assign(session, script);'] }, { more: ['  Object.assign(session, script);', '  session.timer = stub;'] })],
  ['stands in another file and steps over a field that a function it was handed to filled', apart({ ...TIMED, first: ['  const fills = (one) => { one.timer = settle; };'], more: ['  fills(session);'] }, { more: ['  fills(session);', '  session.timer = stub;'] })],
  ['stands in another file and steps over a field that it filled by another name', apart({ ...TIMED, more: ['  const kept = session;', '  kept.timer = settle;'] }, { more: ['  const kept = session;', '  kept.timer = settle;', '  session.timer = stub;'] })],
  ['stands in another file and steps over a field that it filled in brackets', apart({ ...TIMED, more: ["  session['timer'] = settle;"] }, { more: ["  session['timer'] = settle;", '  session.timer = stub;'] })],
  ['stands in another file and fills a field that held nothing by all', apart(TIMED, { more: ['  Object.assign(session, { timer: stub });'] })],
  ['stands in another file and fills a field that held nothing in brackets', apart(TIMED, { more: ["  session['timer'] = stub;"] })],
  ['stands in another file and fills one with nothing that had something', ((given) => apart(given('settle'), { ...given('null'), more: ['  session.send = stub;'] }))((send) => ({ session: ['  const session = {', `    log, send: ${send}, server: starts(1),`, '  };'] }))],
  ['stands in another file and steps over a field that another held nothing in', apart({ first: ['  const other = { send: null };', '  counts(other);'] }, { more: ['  session.send = stub;'] })],
  ['stands in another file and steps over a field that one in it held nothing in', apart({ session: ['  const session = {', '    log, till: { send: null },', '    send: (one) => { log.push(one); },', '  };'] }, { more: ['  session.send = stub;'] })],
  ['stands in another file and holds two by one name', far(renamed({ session: ['  const session = {', '    log,', '    send: (one) => { log.push(one); },', '    close: () => settle(log),', "    'send': stub,", '  };'] }))],
  ['is handed on with a step by the name of one, in quotes', renamed(ROW, { beside: ["'scan': stub,"] }), /"const steps = .* came back at/],
  ['is another further down', below(OTHER, renamed(ROW))],
  ['is another further down and says no more', below(OTHER, renamed({})), /"openDesk" runs no more/],
  ['is a named one further down and says no more', below('openDesk = stub;', renamed({})), /"openDesk" runs no more/],
  ['is emptied where a loop asks', renamed({ more: ['  log.length = 0;'] }, { last: LOOP }, {}, { found: { last: LOOP } }), /"pins \( line \)"/],
  ['is cut where a loop asks', renamed({ more: ['  log.splice(0);'] }, { last: LOOP }, {}, { found: { last: LOOP } }), /"pins \( line \)"/],
  ['says a row more, and a loop asks a function of the test that gives nothing now', renamed(ROW, { last: LOCAL('log, on', '[]') }, {}, { found: { last: LOCAL('log', 'log') } }), /"pins \( line \)"/],
  ['says a row more, and the step stands behind a condition', renamed(ROW, { does: ['if (options) scans.push([folder, options]);'] })],
  ['says a row more, and the function with the step is one of two', renamed(ROW, { as: 'till ? stub : ' })],
  ['says a row more, and the step stands behind a way out', renamed(ROW, { first: ['  if (!desk.log) return;'] })],
  ['says a row more, and a value by its name is another', renamed(ROW, { last: ['  const count = 6;', '  settles(count);'] }, {}, { found: { last: ['  const count = 5;', '  settles(count);'] }, back: ["test.skip('the Dutch list', () => {", '  settles(5);', '});'] }), /"settles \( count \)" came back at/],
  ['says a row more, and the test may not run', renamed(ROW, { call: 'if (till) test' }), /came back at/],
  ['says a row more, and the step goes under the skip', renamed(ROW, { does: ['scans.push(folder);'] }, {}, { back: ["test.skip('the Dutch list', async () => {", '  scans.push([folder, options]);', '});'] })],
]) {
  test(`a renamed test runs no more as it did where its harness ${what}`, () => {
    const said = saidOf(item);
    assert.match(said.join('\n'), told);
  });
}

const [TABLE, OVER] = [['const MARKS = [', "  ['a tile', (hand) => [hand.tile, hand.badge]],", "  ['a list', (hand) => [hand.row]],", '];'], ['for (const [name, tagsOf] of MARKS) {']];
const PINS = 'assert.deepEqual(tones([...tagsOf(hand), badge, button]), []);';
/** Tests in a loop over a table, with other rows for that, for its head and for what each test does. */
const looped = ({ table = TABLE, head = OVER, call = 'test', does = [PINS, 'counts(hand);'], foot = ['}'] } = {}) => [...table, ...head, `  ${call}(\`\${name} is pinned on its tag\`, () => {`, '    const hand = handed(name);', ...does.map((row) => `    ${row}`), '  });', ...foot];
const TILE = ["test('a tile tone is pinned on the tag its parent hands on', () => {", "  const hand = handed('a tile');", `  ${PINS}`, '  shows(hand);', '});'];
/** An item that leaves `now` where others took the tile's test out in the commit that brought `came`. */
const taken = (was, came, now = came, trailers = ['Item: b', 'Item: c', 'Item: d'], more = {}) => ({ start: [...was, ...TILE, PLAIN], since: [[[...came, PLAIN], ...trailers]], now: [...now, PLAIN], ...more });
/** The same with the test that stays before all that, which stands behind no loop then. */
const lost = (was, came, now = came, trailers = ['Item: b', 'Item: c'], more = {}) => ({ start: [PLAIN, ...was, ...TILE], since: [[[PLAIN, ...came], ...trailers]], now: [PLAIN, ...now], ...more });
const EACH = { head: ['MARKS.forEach(([name, tagsOf]) => {'], foot: ['});'] };
const gated = (rows) => ['if (till) {', ...rows, '}'];
const EACH_ROW = [...TABLE, "test.each(MARKS)('%s is pinned on its tag', (name, tagsOf) => {", '  const hand = handed(name);', `  ${PINS}`, '});'];
const CELLS = [TABLE[0], "  ['one', (each) => [each.row]],", "  ['two', (each) => [each.cell]],", '];'];
/** A test in few words, and one in a loop over a table that says nothing of its rows. */
const short = (head, step = 'pins(5);') => [`${head}, () => { ${step} });`];
const FIVES = ['for (const each of MARKS) {', ...short('  test(each[0]', 'pins(5); lasts(1);'), '}'];
/** Tests by the names `more` that others brought, the first behind the condition that the loop in its place stands behind, and each more behind another. */
const inTwo = (one, ...more) => ({ start: [PLAIN, ...short("test('a tile tone is pinned on the tag its parent hands on'", 'sold(1);')], since: [
  [[PLAIN, ...gated(short(`test('${one}'`)), ...more.flatMap((each) => ['if (land) {', ...short(`test('${each}'`), '}'])], 'Item: b'], [[PLAIN, ...gated([...CELLS, ...FIVES])], 'Item: b']], now: [PLAIN, ...gated([...CELLS, ...FIVES])] });
const [LESS, NONE] = [{ does: ['counts(tones(tagsOf(hand)));'] }, { table: ['const MARKS = [];'] }];

for (const [what, item] of [
  ['came with the loss', taken([], looped())],
  ['was there, and got the step with the loss', taken(looped(LESS), looped())],
  ['says more now', taken([], looped(), looped({ does: [PINS, 'counts(hand);', 'lasts(hand);'] }))],
  ['stands in another loop', taken([], looped(EACH))],
  ['loops over what its table holds', taken([], looped({ table: ["const MARKS = { 'a tile': tile, 'a list': list };"], head: ['for (const [name, tagsOf] of Object.entries(MARKS)) {'] }))],
  ['loops over a list in its place', taken([], looped({ table: [], head: ["for (const [name, tagsOf] of [['a tile', tile], ['a list', list]]) {"] }))],
  ['is one for each row', taken([], EACH_ROW)],
  ['stands behind the condition it stood behind', inTwo('one')],
  ['has its rows from the file', taken([], looped({ table: ['const tile = (hand) => [hand.tile, hand.badge];', ...TABLE.slice(0, 1), "  ['a tile', tile],", '];'] }))],
]) test(`what others took out runs on in a test that loops over a table and ${what}`, () => assert.deepEqual(saidOf(item), []));

for (const [what, item] of [
  ['whose table is cut now', lost([], looped(), looped({ table: [...TABLE.slice(0, -1), '].filter(() => !OFF);'] }))],
  ['whose table lost its rows', lost([], looped(), looped(NONE))],
  ['whose table lost one row', lost([], looped(), looped({ table: [TABLE[0], ...TABLE.slice(2)] }))],
  ['whose table lost one row that no step of it says', taken(short("test('a tile tone is pinned on the tag its parent hands on'"), [...CELLS, ...FIVES], [...CELLS.slice(0, 2), '];', ...FIVES], ['Item: b'], { start: [PLAIN, ...short("test('a tile tone is pinned on the tag its parent hands on'")] })],
  ['whose table never had a row', lost([], looped(NONE))],
  ['whose table is worked out', lost([], looped({ table: ['const MARKS = rows.filter((one) => one.on);'] }))],
  ['whose loop has a condition now', lost([], looped(), looped({ head: ['if (till) for (const [name, tagsOf] of MARKS) {'] }))],
  ['whose loop has a way on now', lost([], looped(), looped({ head: [...OVER, '  if (!tagsOf) continue;'] }))],
  ['whose loop had a condition', lost([], gated(looped()))],
  ['which may not run now', lost([], looped(), looped({ call: 'if (till) test' }))],
  ['which is skipped now', lost([], looped(), looped({ call: 'test.skip' }))],
  ['which has a test for each row and is skipped now', lost([], EACH_ROW, EACH_ROW.map((row) => row.replace('test.each', 'test.skip.each')))],
  ['which the item brought', lost([], [], looped())],
  ['which the item brought, and which says a name of it alone', { ...lost([], []), now: [PLAIN, ...looped({ table: ["const MARKS = ['one', 'two'];"], head: ['for (const name of MARKS) {'], does: ['tones(name);'] })] }],
  ['which got the step from the item', lost(looped(LESS), looped(LESS), looped())],
  ['which nobody says they brought', lost([], looped(), looped(), [])],
  ['which has the step no more, and the skip has it', lost([], looped(LESS), looped(LESS), ['Item: b'], { back: ["test.skip('the Dutch list', async () => {", `  ${PINS}`, '});'] })],
  ['which was skipped until now', lost([], looped({ call: 'test.skip' }), looped())],
  ['which this item brought in a commit before', ((one) => ({ ...one, since: [...one.since, [one.now, 'Item: a']] }))(lost([], [], looped()))],
  ['behind a condition that another test they took out stood behind', inTwo('one', 'two')],
]) {
  test(`what others took out is muted in a loop ${what}`, () => {
    const said = saidOf(item);
    assert.match(said.join('\n'), /gone: web\/desk\.test\.js:\d+ in commit [0-9a-f]{12}: "a tile tone is pinned on the tag its parent hands on": /);
  });
}
