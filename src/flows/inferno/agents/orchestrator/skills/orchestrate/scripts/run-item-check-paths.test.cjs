'use strict';

// `verification.item_checks`: the host's checks verify-item adds to an item's own `finalize_check`,
// each for every item whose change holds a path its globs match. An added check runs where the
// item's own does, once per command, is recorded in the proof beside it, and its red is the item's
// red. An item whose change reaches no entry, and a host without the key, run as before. Where a
// check runs: run-item-check.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { fixture } = require('./run-attribution-fixture.cjs');
const { checksRead } = require('./run-item-check.cjs');
const { writeFile } = require('./test-write.cjs');
const { CHECK, REFUSED, configOf, hostOf, placed, refuse, wrapCalls } = require('./run-item-check-fixture.cjs');

const CONFIG = '.specs-inferno/config.yaml';
const GUARD = 'echo guard ran';
const RED = 'echo guard is red; exit 1';

/** `item_checks` as a host writes it: one block entry per pair of globs and check. */
const entries = (...pairs) => `  item_checks:\n${pairs.map(([globs, check]) => `    - paths: ${JSON.stringify(globs)}\n      check: ${JSON.stringify(check)}\n`).join('')}`;
/** The host config of configOf with `extra` in its verification block. */
const withKeys = (extra, options = { run: false }) => `${configOf(options).replace(/verification:\n/, '')}`.replace('  base_branch: main\n', `  base_branch: main\nverification:\n${extra}`);

/** `items` dispatched as `selector` and built by `files`, on the host `config` describes, the result frozen by `accept`. */
function built(t, items, config, files, selector = ['--item', 'a'], accept = 'accepted') {
  const f = hostOf(fixture(t, items));
  f.write(CONFIG, config);
  f.land(CONFIG);
  const dispatch = f.start(...selector);
  for (const file of files) f.write(file, 'module.exports = 2;\n');
  f[accept](dispatch, files);
  return f;
}

const proofOf = (f, id = 'a') => JSON.parse(fs.readFileSync(path.join(f.cache, 'specsmd-inferno', 'repo', 'item-proofs', 'alpha', `${id}.json`), 'utf8'));
const ran = (f, id = 'a') => proofOf(f, id).commands.map((entry) => [entry.item || entry.items, entry.command, entry.exit]);
const human = (f, ...args) => f.human('verify-item', ...(args.length > 0 ? args : ['a']), '--tree', f.root);

test('an item with no finalize_check whose change reaches an entry runs its check, and a red one fails verify-item with its log', (t) => {
  const f = built(t, { a: { editable: ['src/a.ts'] } }, withKeys(entries([['src/**'], RED])), ['src/a.ts']);
  const shown = human(f);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^PASS a carries no finalize_check$/m);
  const [, log] = /^FAIL \d+s echo guard is red; exit 1 -> (\S+)\nguard is red$/m.exec(shown.out);
  assert.equal(fs.readFileSync(log, 'utf8'), 'guard is red\n');
  assert.equal(proofOf(f).passed, false);
  assert.deepEqual(ran(f), [[['a'], RED, 1]]);
  assert.equal(proofOf(f).commands[0].log, log);
  assert.deepEqual(f.verify('a').data.checks.map((entry) => [entry.items, entry.command, entry.code]), [[['a'], RED, 1]]);
});

test('an item whose change reaches no entry runs none, and a path outside the item reaches one, since the item changed it', (t) => {
  const items = { a: { editable: ['docs/a.md'], check: CHECK } };
  const f = built(t, items, withKeys(entries([['src/**'], RED])), ['docs/a.md']);
  assert.equal(human(f).code, 0);
  assert.deepEqual(ran(f), [['a', CHECK, 0]]);

  const outside = built(t, items, withKeys(entries([['src/**'], GUARD])), ['docs/a.md', 'src/b.ts'], ['--item', 'a'], 'acceptedPast');
  const shown = human(outside);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^outside a ownership\.editable: src\/b\.ts$/m);
  assert.match(shown.out, /^PASS \d+s echo guard ran$/m);

  // A path no builder reported is one the item answers for too.
  const unreported = built(t, items, withKeys(entries([['src/**'], GUARD])), ['docs/a.md']);
  unreported.write('src/b.ts', 'export {};\n');
  const told = human(unreported);
  assert.match(told.out, /^outside a ownership\.editable: src\/b\.ts$/m);
  assert.match(told.out, /^PASS \d+s echo guard ran$/m);
});

test('an uncommitted new file and a committed change of the item both reach an entry', (t) => {
  const f = built(t, { a: { editable: ['src/'] } }, withKeys(entries([['src/new.ts'], GUARD], [['src/old.ts'], 'echo old ran'])), ['src/old.ts']);
  f.land('src/old.ts');
  f.write('src/new.ts', 'export {};\n');
  assert.equal(human(f).code, 0);
  assert.deepEqual(ran(f), [[['a'], GUARD, 0], [['a'], 'echo old ran', 0]], 'in the order the config lists them');
});

test('a command runs once: an entry equal to the item\'s own check adds nothing, nor does a second entry with the same check', (t) => {
  const f = built(t, { a: { editable: ['a.cjs'], check: CHECK } }, withKeys(entries([['**'], CHECK], [['*.cjs'], GUARD], [['a.cjs'], GUARD])), ['a.cjs']);
  const shown = human(f);
  assert.equal(shown.code, 0, shown.out);
  assert.deepEqual(ran(f), [['a', CHECK, 0], [['a'], GUARD, 0]]);

  // Two items of a batch with one check each keep their own run of it.
  const two = built(t, { a: { editable: ['a.cjs'], check: CHECK }, b: { editable: ['b.cjs'], check: CHECK } }, withKeys(entries([['**'], CHECK])), ['a.cjs', 'b.cjs'], ['--items', 'a,b']);
  assert.equal(human(two, '--items', 'a,b').code, 0);
  assert.deepEqual(ran(two), [['a', CHECK, 0], ['b', CHECK, 0]]);
});

test('a red entry beside the item\'s green check fails verify-item and prints both, and each writes its own log', (t) => {
  const f = built(t, { a: { editable: ['a.cjs'], check: CHECK } }, withKeys(entries([['**'], RED])), ['a.cjs']);
  const shown = human(f);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^PASS \d+s echo item check ran\nFAIL \d+s echo guard is red; exit 1 -> \S+\nguard is red$/m);
  const [own, added] = proofOf(f).commands;
  assert.notEqual(own.log, added.log);
  assert.deepEqual([own.tail, added.tail], [['item check ran'], ['guard is red']]);
});

test('with verification.session an entry runs in the session of the item\'s own check, and opens it for an item with none', (t) => {
  const config = withKeys(entries([['**'], GUARD]), { session: true });
  const f = built(t, { a: { editable: ['a.cjs'], check: CHECK } }, config, ['a.cjs']);
  assert.equal(human(f).code, 0);
  assert.deepEqual(wrapCalls(f).map((call) => [call.mode, call.test]), [['open', null], ['run', CHECK], ['run', GUARD], ['close', null]]);
  assert.deepEqual(ran(f), [['a', placed(f.root, CHECK), 0], [['a'], placed(f.root, GUARD), 0]]);

  const none = built(t, { a: { editable: ['a.cjs'] } }, config, ['a.cjs']);
  assert.equal(human(none).code, 0);
  assert.deepEqual(wrapCalls(none).map((call) => [call.mode, call.test]), [['open', null], ['run', GUARD], ['close', null]]);
  assert.deepEqual(ran(none), [[['a'], placed(none.root, GUARD), 0]]);
});

test('a batch runs an entry once for all its items, whichever of them reached it, and each item\'s proof holds the run', (t) => {
  const items = { a: { editable: ['a.cjs'] }, b: { editable: ['b.cjs'], check: CHECK } };
  const f = built(t, items, withKeys(entries([['**'], 'echo ran >> ../runs; echo guard ran'], [['b.cjs'], RED])), ['a.cjs', 'b.cjs'], ['--items', 'a,b']);
  assert.equal(human(f, '--items', 'a,b').code, 2);
  assert.equal(fs.readFileSync(path.join(path.dirname(f.root), 'runs'), 'utf8'), 'ran\n');
  for (const id of ['a', 'b']) {
    assert.equal(proofOf(f, id).passed, false, 'the red of an entry is every item\'s red');
    assert.deepEqual(ran(f, id), [['b', CHECK, 0], [['a', 'b'], 'echo ran >> ../runs; echo guard ran', 0], [['a', 'b'], RED, 1]]);
  }
});

test('an entry the wrapper refused twice is no verdict for verify-item, as the item\'s own check is', (t) => {
  const f = built(t, { a: { editable: ['a.cjs'], check: CHECK } }, withKeys(entries([['**'], GUARD]), { refused: REFUSED }), ['a.cjs']);
  refuse(f, 2, GUARD);
  const shown = human(f);
  assert.equal(shown.code, 5, shown.out);
  assert.match(shown.out, /^PASS \d+s .*'echo item check ran'\nNO VERDICT .*'echo guard ran' -> \S+\nwrapper: no machine free$/m);
  assert.match(shown.out, /^1 of 2 item check\(s\) got no verdict: /m);
});

test('an entry whose check writes the item\'s file with the bytes it held is listed under verification.rewrites by its command', (t) => {
  const same = 'cp a.cjs ../kept; cat ../kept > a.cjs';
  const f = built(t, { a: { editable: ['a.cjs'] } }, withKeys(entries([['**'], same])), ['a.cjs']);
  assert.equal(human(f).code, 2);
  f.write(CONFIG, withKeys(`${entries([['**'], same])}  rewrites:\n    ${JSON.stringify(same)}: ["a.cjs"]\n`));
  const listed = human(f);
  assert.equal(listed.code, 0, listed.out);
});

test('verify-item\'s mark names what an added check reads: its finalize_scopes entry, else the paths it is for', () => {
  const verification = { finalize_scopes: { [GUARD]: ['guards/**'] } };
  const items = [{ spec: { manifest: {} } }];
  assert.deepEqual(checksRead({ verification }, items, [], ['a.cjs'], [{ check: GUARD, paths: ['src/**'] }, { check: RED, paths: ['src/**'] }]), ['a.cjs', 'guards/**', 'src/**']);
});

test('a --config file inherits verification.item_checks, its own list wins, and an empty one runs none', (t) => {
  const f = built(t, { a: { editable: ['a.cjs'] } }, withKeys(entries([['**'], GUARD])), ['a.cjs']);
  const selected = path.join(path.dirname(f.root), 'selected.yaml');
  const under = (body) => {
    writeFile(selected, body);
    const result = human(f, 'a', '--config', selected);
    assert.equal(result.code, 0, result.out);
    return ran(f);
  };
  assert.deepEqual(under('verification:\n  integrate:\n    - echo one\n'), [[['a'], GUARD, 0]]);
  assert.deepEqual(under(`verification:\n${entries([['**'], 'echo other ran'])}`), [[['a'], 'echo other ran', 0]]);
  assert.deepEqual(under('verification:\n  item_checks: []\n'), []);
});

test('a verification.item_checks of another shape is BAD_CONFIG with the shape it needs, and runs nothing', (t) => {
  const f = built(t, { a: { editable: ['a.cjs'], check: 'echo ran > ../ran' } }, withKeys('  integrate:\n    - echo one\n'), ['a.cjs']);
  for (const body of [
    '  item_checks: "echo one"\n',
    '  item_checks:\n    - echo one\n',
    '  item_checks: [{ paths: ["src/**"], check: "echo one" }]\n',
    '  item_checks:\n    - check: "echo one"\n',
    '  item_checks:\n    - paths: ["src/**"]\n',
    '  item_checks:\n    - paths: "src/**"\n      check: "echo one"\n',
    '  item_checks:\n    - paths: [""]\n      check: "echo one"\n',
    '  item_checks:\n    - paths: ["src/**"]\n      check: " "\n',
    '  item_checks:\n    - paths: ["src/**"]\n      check: "echo one"\n      scope: ["src/**"]\n',
  ]) {
    f.write(CONFIG, `verification:\n${body}`);
    const result = human(f);
    assert.equal(result.code, 2, body + result.out);
    assert.match(result.out, /\[BAD_CONFIG\] verification\.item_checks in \S+config\.yaml must be a block list, each entry a map of paths, a list of path globs, and check, one shell command, and nothing else/, body);
  }
  assert.ok(!fs.existsSync(path.join(path.dirname(f.root), 'ran')));
});

test('the item_checks lines the config example documents under verification read as the key this runner takes', (t) => {
  const example = fs.readFileSync(path.join(__dirname, '../../../config.example.yaml'), 'utf8');
  const [block] = /^ {2}# item_checks:.*\n(?: {2}# {3,}.*\n)+/m.exec(example.slice(example.indexOf('\nverification:'), example.indexOf('\ndoubles:')));
  const f = fixture(t, { a: { editable: ['a.cjs'] } });
  f.write(CONFIG, `verification:\n${block.replace(/^ {2}# /gm, '  ')}`);
  const [entry, ...rest] = lib.readConfig(f.root).verification.item_checks;
  assert.deepEqual([Object.keys(entry).sort(), rest], [['check', 'paths'], []]);
});
