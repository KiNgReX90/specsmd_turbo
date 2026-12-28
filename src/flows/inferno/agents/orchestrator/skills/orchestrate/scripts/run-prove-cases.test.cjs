'use strict';

// What moves in a case registry an item changed leaves its real-app prove standing, and what does not. The item's own
// cases, those its diff changed and those a spec of the proven items names, hold their text to the walk; every other case
// may move as a clean fold or a sibling's block moves it. The proof is asked from HEAD alone, so one repository
// answers for many folds: each is taken back once it was asked. The landing itself: run-item-prove-order.test.cjs.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { proofAtHead, proofPath, readItemProof } = require('./run-item-proof.cjs');
const { proveOwed, refuseUnproven } = require('./run-prove-owed.cjs');
const { writeFile } = require('./test-write.cjs');
const { HOST, ITEMS, PATHS, configure, setup, work } = require('./run-real-app-prove-fixture.cjs');

const REGISTRY = 'integration/TEST-CASES.md';
const LATER = 'integration/MORE-CASES.md';
const LARGE = 'integration/LARGE-CASES.md';
const OPENER = '^### (TC-\\d+)';
const JOURNEY = 'integration/a.journey.mjs';
const SOURCE = 'one\ntwo\nthree\nfour\nfive\n';
const cases = (...ids) => ids.map((id) => `### ${id} A case\n1. Open.\n2. Read.\n3. Save.\n4. Close.\n`).join('\n');
const PLAN = `Read this first.\n\n${cases('TC-1', 'TC-2', 'TC-3', 'TC-10', 'TC-20')}\n## Hand checks\n\n- HC-1 look\n- HC-2 listen\n`;

/** `text` with the line `was` of the case `id` reading `now`. */
function recased(text, id, was, now) {
  const next = text.replace(new RegExp(`(### ${id} [^#]*?)${was}`), `$1${now}`);
  assert.notEqual(next, text, `${id} holds no ${was}`);
  return next;
}
const quit = (text, ...ids) => ids.reduce((so, id) => recased(so, id, '4\\. Close\\.', '4. Quit.'), text);

/** The registries of a host, each as its path and its case opener. */
const registries = (...files) => `cases:\n  files:\n${files.map(([file, opener]) => `    - path: ${file}\n      case: '${opener}'\n`).join('')}`;

/** Item a, or `ids` proven as one unit, walked green over its journey and what `change` makes of the registries in `base`; `says` is added to each spec, `between` runs between the item's commit and its walk, and `unit` is what that walk covers. */
function walked(t, { base = { [REGISTRY]: PLAN }, change = {}, named = registries([REGISTRY, OPENER]), says = { a: 'It walks TC-2.' }, items = ITEMS, ids = ['a'], between = () => {}, unit = ids } = {}) {
  const f = setup(t, HOST, items);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}${named}`);
  for (const [file, body] of Object.entries({ [JOURNEY]: SOURCE, 'a.cjs': SOURCE, ...base })) f.moveBase(file, body);
  f.git('merge', '-q', '--no-edit', 'main');
  for (const [id, line] of Object.entries(says)) {
    const spec = `.specs-inferno/intents/alpha/work-items/${id}.md`;
    f.write(spec, `${fs.readFileSync(path.join(f.root, spec), 'utf8')}\n${line}\n`);
    f.land(spec);
  }
  const files = { [JOURNEY]: SOURCE.replace('one', 'open'), 'a.cjs': SOURCE.replace('one', 'first'), [REGISTRY]: recased(PLAN, 'TC-1', '1. Open.', '1. Open it.'), ...change };
  if (ids.length === 1) work(f, files);
  else {
    const chain = f.start('--items', ids.join(','));
    for (const [file, body] of Object.entries(files)) f.write(file, body);
    f.accepted(chain, Object.keys(files));
    f.land(...Object.keys(files));
  }
  between(f);
  const proven = f.human('verify-item', ...(unit.length === 1 ? unit : ['--items', unit.join(',')]), '--tree', f.root);
  assert.equal(proven.code, 0, proven.out);
  assert.equal(owes(f), null);
  return f;
}

const owes = (f, id = 'a') => proveOwed(f.root, 'alpha', id, lib.readConfig(f.root));
const held = (f, file = REGISTRY) => fs.readFileSync(path.join(f.root, file), 'utf8');
const baseGit = (f, ...args) => execFileSync('git', args, { cwd: path.join(path.dirname(f.root), 'base'), encoding: 'utf8' }).trim();

/** What `ask` says once `move` ran, and both branches back where they stood. */
function after(f, move, ask = () => owes(f)) {
  const [tip, base] = [f.git('rev-parse', 'HEAD'), f.git('rev-parse', 'main')];
  move();
  const said = ask();
  f.git('reset', '-q', '--hard', tip);
  baseGit(f, 'reset', '-q', '--hard', base);
  return said;
}
/** Fold a base that holds `files` into the item's branch. */
function fold(f, files) {
  for (const [file, body] of Object.entries(files)) f.moveBase(file, body);
  f.git('merge', '-q', '--no-edit', 'main');
}
const stands = (f, move, why) => assert.equal(after(f, move), null, why);
const owed = (f, move, why) => {
  const said = after(f, move);
  assert.ok(said, `the walk stands: ${why}`);
  assert.match(said.why, /was taken over an older state of its paths/, why);
};

test('a fold holds a case the item changed or its spec names to the text that was walked, whatever it did to it, and no case whose id only starts alike', (t) => {
  const f = walked(t);
  const to = (body) => () => fold(f, { [REGISTRY]: body });
  stands(f, to(quit(PLAN, 'TC-3', 'TC-10', 'TC-20')), 'TC-10 and TC-20 are neither TC-1 nor TC-2');
  stands(f, to(PLAN.replace(cases('TC-3', 'TC-10'), cases('TC-10', 'TC-3'))), 'others in another order');
  stands(f, to(`${PLAN.replace('Read this first.', 'Read this now.')}- HC-3 smell\n`), 'lines outside every case, which the item left as they were');
  owed(f, to(quit(PLAN, 'TC-1')), 'the last step of the case it changed');
  owed(f, to(quit(PLAN, 'TC-2')), 'a step of the case it names');
  owed(f, to(PLAN.replace('### TC-2 ', '### TC-9 ')), 'a named case renamed');
  owed(f, to(PLAN.replace(`${cases('TC-2')}\n`, '')), 'a named case gone');
  owed(f, to(`${PLAN}\n### TC-2 Again\n1. Other.\n`), 'a named case there twice');
  owed(f, to(`${PLAN}\n### TC-1 Again\n1. Other.\n`), 'its own case there twice');
  owed(f, to(recased(PLAN, 'TC-2', '3. Save.', '### Part two\n3. Save.')), 'a named case cut short by a heading');
  owed(f, () => {
    fold(f, { [REGISTRY]: quit(PLAN, 'TC-1') });
    fold(f, { [REGISTRY]: quit(PLAN, 'TC-1', 'TC-3') });
  }, 'its own case in a fold before the last');
  owed(f, () => {
    fold(f, { [REGISTRY]: quit(PLAN, 'TC-3') });
    f.write('integration/other.journey.mjs', SOURCE);
    f.land('integration/other.journey.mjs');
  }, 'a path of the item beside its diff, by its own hand');
  owed(f, () => {
    baseGit(f, 'update-index', '--chmod=+x', 'a.cjs');
    baseGit(f, 'commit', '-qm', 'the source is a program');
    baseGit(f, 'checkout', '-q', '--', 'a.cjs');
    fold(f, { [REGISTRY]: quit(PLAN, 'TC-3') });
  }, 'another path of the diff with the same bytes under another mode');
  owed(f, () => {
    baseGit(f, 'mv', REGISTRY, LATER);
    baseGit(f, 'commit', '-qm', 'the registry moved');
    f.git('merge', '-q', '--no-edit', 'main');
    configure(f, fs.readFileSync(path.join(f.root, '.specs-inferno/config.yaml'), 'utf8').replace(registries([REGISTRY, OPENER]), registries([REGISTRY, OPENER], [LATER, OPENER])));
  }, 'the registry renamed, and both names configured');
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}${registries([`./${REGISTRY}`, OPENER])}`);
  owed(f, to(quit(PLAN, 'TC-3')), 'a config that names no path of the diff');
});

test('a fold that changed a source of the diff behind a case of others owes the walk, however the user\'s git shows a merge', (t) => {
  const f = walked(t, { items: { ...ITEMS, b: { editable: ['b.cjs'], check: 'node -e "0"' } }, says: { a: 'It walks TC-2.', b: 'It walks TC-3.' } });
  for (const shown of ['off', 'remerge', 'combined', 'first-parent']) {
    f.git('config', 'log.diffMerges', shown);
    owed(f, () => {
      f.write(REGISTRY, quit(held(f), 'TC-3'));
      f.land(REGISTRY);
      fold(f, { 'a.cjs': SOURCE.replace('five', 'fifth') });
    }, `log.diffMerges=${shown}`);
  }
});

test('each registry of the diff is held by itself, one written with other line ends and one path under two openers among them', (t) => {
  const more = cases('TC-101', 'TC-102', 'TC-103').replace(/\n/g, '\r\n');
  // Git reads the start of a file to tell a text, so it folds this one, and this step reads no text in it.
  const large = `${cases('TC-201', 'TC-202')}\n## Notes\n${'A note.\n'.repeat(1200)}\0\n`;
  const f = walked(t, {
    base: { [REGISTRY]: PLAN, [LATER]: more, [LARGE]: large },
    change: { [LATER]: recased(more, 'TC-101', '1. Open.', '1. Open it.'), [LARGE]: recased(large, 'TC-201', '1. Open.', '1. Open it.') },
    named: registries([REGISTRY, OPENER], [REGISTRY, '^- (HC-\\d+)'], [LATER, OPENER], [LARGE, OPENER]), says: { a: 'It walks TC-102 and HC-1.' },
  });
  const [first, second] = [quit(PLAN, 'TC-3').replace('HC-2 listen', 'HC-2 listen twice'), quit(more, 'TC-103')];
  stands(f, () => fold(f, { [REGISTRY]: first, [LATER]: second }), 'cases of others in both');
  owed(f, () => fold(f, { [REGISTRY]: first, [LATER]: quit(more, 'TC-101') }), 'the case it changed in the second');
  owed(f, () => fold(f, { [REGISTRY]: first, [LATER]: quit(more, 'TC-102') }), 'the case it names in the second');
  owed(f, () => fold(f, { [REGISTRY]: first.replace('HC-1 look', 'HC-1 look twice') }), 'a case it names that the second opener of the path opens');
  owed(f, () => fold(f, { [LARGE]: quit(large, 'TC-201') }), 'a registry that reads as no text');
  owed(f, () => fold(f, { [LARGE]: quit(large, 'TC-201').replace('\0', '') }), 'a registry that read as no text when it was walked');
});

test('what only a fold brought in between the item\'s start and its walk is the base\'s to change again, and what the item\'s line changed there itself is not', (t) => {
  const planned = quit(PLAN, 'TC-10').replace('Read this first.', 'Read this now.').replace('## Hand checks', `${cases('TC-30', 'TC-40')}\n## Hand checks`);
  const f = walked(t, { between: (run) => {
    fold(run, { [REGISTRY]: planned });
    work(run, { [REGISTRY]: recased(held(run), 'TC-40', '1. Open.', '1. Open it.') });
  } });
  const to = (body) => () => fold(f, { [REGISTRY]: body });
  stands(f, to(quit(planned, 'TC-30')), 'a case the fold reserved, and its own intent writes now');
  stands(f, to(recased(planned, 'TC-10', '1. Open.', '1. Start.')), 'a case the fold changed');
  stands(f, to(planned.replace('Read this now.', 'Read this then.')), 'a line outside every case that the fold changed');
  stands(f, () => {
    fold(f, { [REGISTRY]: quit(planned, 'TC-30') });
    fold(f, { [REGISTRY]: quit(planned, 'TC-30').replace(`${cases('TC-20')}\n`, '') });
  }, 'one fold after another');
  owed(f, to(quit(planned, 'TC-1')), 'the case it changed before the fold');
  owed(f, to(quit(planned, 'TC-2')), 'the case it names, which no commit of its line changed');
  owed(f, to(quit(planned, 'TC-40')), 'a case the fold brought and a commit behind it changed');
  owed(f, to(quit(planned, 'TC-30', 'TC-40')), 'that one beside a case of others');
  after(f, to(quit(planned, 'TC-30')), () => assert.equal(calls(f, 'diff-tree', () => owes(f)), 5, 'the fold once, for the case the registry did not always hold'));
  after(f, to(quit(recased(planned, 'TC-10', '1. Open.', '1. Start.'), 'TC-30')), () => {
    const asked = () => assert.equal(owes(f), null);
    assert.equal(calls(f, 'merge-tree', asked), 2, 'a case the registry always held and one it did not read each fold once between them');
    // The line behind the walk, the one before it for the registry and for every file, and the fold in each of those two: its sides, and git's own merge.
    assert.deepEqual(['diff-tree', 'cat-file'].map((word) => calls(f, word, asked)), [7, 12]);
  });
});

test('the case an item changed before the base renamed the registry is the item\'s under the new name too', (t) => {
  const f = walked(t, { between: (run) => {
    baseGit(run, 'mv', REGISTRY, LATER);
    baseGit(run, 'commit', '-qm', 'the registry moved');
    run.git('merge', '-q', '--no-edit', 'main');
    configure(run, `${HOST}${PATHS}  ${run.prove(0)}${registries([LATER, OPENER])}`);
    run.accepted(run.call('dispatch-log', 'alpha', '--items', 'a', '--no-builder', '--tree', run.root).data.dispatch_id, [REGISTRY, LATER]);
  } });
  stands(f, () => fold(f, { [LATER]: quit(PLAN, 'TC-3', 'TC-20') }), 'cases nobody here changed');
  owed(f, () => fold(f, { [LATER]: quit(PLAN, 'TC-1') }), 'the case it changed under the old name');
  owed(f, () => fold(f, { [LATER]: quit(PLAN, 'TC-2') }), 'the case it names');
});

test('two items walked as one unit hold what the line changed since the first of them started, read once for both', (t) => {
  const planned = quit(PLAN, 'TC-10');
  const f = walked(t, {
    items: { ...ITEMS, b: { editable: ['b.cjs', 'integration/'], check: 'node -e "0"' } }, says: { a: 'It walks TC-2.', b: 'It walks nothing.' }, unit: ['a', 'b'],
    between: (run) => {
      fold(run, { [REGISTRY]: planned });
      work(run, { 'b.cjs': 'b\n', [REGISTRY]: recased(held(run), 'TC-20', '1. Open.', '1. Open it.') }, { item: 'b' });
      run.git('commit', '-q', '--amend', '-m', 'item b\n\nItem: b');
    },
  });
  const both = () => [owes(f), owes(f, 'b')];
  const to = (body) => () => fold(f, { [REGISTRY]: body });
  for (const id of ['TC-1', 'TC-2', 'TC-20']) assert.ok(after(f, to(quit(planned, id)), both).every(Boolean), `${id} of the unit`);
  after(f, to(recased(planned, 'TC-10', '1. Open.', '1. Start.')), () => {
    assert.deepEqual(both(), [null, null], 'a case only the base changed');
    const config = lib.readConfig(f.root);
    // The line behind the walk once for each item, and once for the unit the one before it, the sides of its fold and git's own merge of those.
    assert.equal(calls(f, 'diff-tree', () => refuseUnproven(f.root, ['a', 'b'], {}, config)), 5);
  });
  after(f, to(quit(planned, 'TC-3')), () => assert.equal(calls(f, 'diff-tree', both), 4, 'and that one not at all where no part of their diff moved'));
});

test('a case that a fold between the item\'s start and its walk was resolved in by hand is the item\'s', (t) => {
  const planned = quit(recased(PLAN, 'TC-1', '1. Open.', '1. Start.'), 'TC-10');
  const f = walked(t, { between: (run) => {
    run.moveBase(REGISTRY, planned);
    assert.throws(() => run.git('merge', '-q', '--no-edit', 'main'));
    run.write(REGISTRY, recased(quit(PLAN, 'TC-10', 'TC-20'), 'TC-1', '1. Open.', '1. Open it.'));
    run.land(REGISTRY);
    run.accepted(run.call('dispatch-log', 'alpha', '--items', 'a', '--no-builder', '--tree', run.root).data.dispatch_id, [REGISTRY]);
  } });
  stands(f, () => fold(f, { [REGISTRY]: recased(planned, 'TC-10', '1. Open.', '1. Start.') }), 'the base\'s own case, which the hand left as the base wrote it');
  owed(f, () => fold(f, { [REGISTRY]: recased(planned, 'TC-20', '1. Open.', '1. Start.') }), 'a case the hand changed');
});

test('the lines outside every case are held once the item changed them', (t) => {
  const f = walked(t, { change: { [REGISTRY]: `${recased(PLAN, 'TC-1', '1. Open.', '1. Open it.')}- HC-3 smell\n` } });
  stands(f, () => fold(f, { [REGISTRY]: quit(PLAN, 'TC-3') }), 'a case of others');
  owed(f, () => fold(f, { [REGISTRY]: PLAN.replace('Read this first.', 'Read this now.') }), 'a line beside those it changed');
});

test('a commit of a sibling, or a fold resolved by hand, leaves the walk standing only over cases that are none of the item\'s', (t) => {
  const f = walked(t, { items: { ...ITEMS, b: { editable: ['b.cjs'], check: 'node -e "0"' } }, says: { a: 'It walks TC-2.', b: 'It walks TC-3, TC-1 and TC-2.' } });
  const by = (...ids) => () => {
    f.write(REGISTRY, quit(held(f), ...ids));
    f.land(REGISTRY);
  };
  stands(f, by('TC-3'), 'the sibling\'s own case');
  stands(f, () => {
    f.write('b.cjs', 'module.exports = 2;\n');
    f.land('b.cjs');
    by('TC-3')();
  }, 'its own source too, which is no path of item a');
  owed(f, by('TC-3', 'TC-1'), 'its own and the one item a changed');
  owed(f, by('TC-3', 'TC-2'), 'its own and the one item a names');
  owed(f, by('TC-10'), 'a case nobody names');
  const theirs = quit(recased(PLAN, 'TC-1', '1. Open.', '1. Start.'), 'TC-10');
  const resolved = (text, base = theirs) => () => {
    f.moveBase(REGISTRY, base);
    assert.throws(() => f.git('merge', '-q', '--no-edit', 'main'));
    f.write(REGISTRY, text);
    f.land(REGISTRY);
  };
  const kept = quit(recased(PLAN, 'TC-1', '1. Open.', '1. Open it.'), 'TC-10');
  stands(f, resolved(kept), 'its own case as it was walked, the base\'s as the base wrote it');
  stands(f, resolved(kept, quit(theirs, 'TC-2')), 'the case it names as it was walked too, though the base had changed it');
  owed(f, resolved(quit(kept, 'TC-20')), 'a hand of its own in a case of others');
  owed(f, resolved(recased(kept, 'TC-1', '1. Open it.', '1. Start.')), 'its own case as the base wrote it');
});

test('a joint proof holds the cases of each of its items for all of them, asked together or apart, and an item that left the ledger holds none', (t) => {
  const f = walked(t, { items: { ...ITEMS, b: { editable: ['b.cjs'], check: 'node -e "0"' } }, ids: ['a', 'b'], change: { 'b.cjs': 'b\n' }, says: { a: 'It walks TC-2.', b: 'It walks TC-3.' } });
  const config = lib.readConfig(f.root);
  const all = () => ['a', 'b'].map((id) => proofAtHead(f.root, 'alpha', id, config));
  const refused = () => { try { refuseUnproven(f.root, ['a', 'b'], {}, config); } catch (error) { return error.message; } return null; };
  const told = after(f, () => fold(f, { [REGISTRY]: quit(PLAN, 'TC-3') }), () => [owes(f), owes(f, 'b'), refused()]);
  assert.ok(told[0] && told[1], 'the case item b names moved, and one walk covers both');
  assert.match(told[2], /nothing integrated: a: [^;]*older state[^;]*; b: [^;]*older state/);
  const move = () => fold(f, { [REGISTRY]: quit(PLAN, 'TC-10') });
  after(f, move, () => {
    assert.deepEqual([owes(f), owes(f, 'b'), refused()], [null, null, null]);
    assert.equal(calls(f, 'merge-tree', refused), 2, 'the fold is read once for each item of the proof, and not again for the second one asked');
    const seen = new Map();
    const shared = ['a', 'b'].map((id) => proofAtHead(f.root, 'alpha', id, config, seen));
    assert.deepEqual(shared, all());
    assert.deepEqual(shared.map(({ state, cases: { files } }) => [state, files]), [['stale', [REGISTRY]], ['stale', [REGISTRY]]]);

    // A session that ended between the two writes leaves an older run of the same diff at item b, and that run was red.
    const file = proofPath(f.root, 'alpha', 'b');
    const proof = readItemProof(f.root, 'alpha', 'b');
    writeFile(file, JSON.stringify({ ...proof, passed: false, real_app: { ...proof.real_app, exit: 1 } }));
    assert.match(refused(), /nothing integrated: b: /);
    writeFile(file, JSON.stringify(proof));

    const state = '.specs-inferno/state.yaml';
    f.write(state, held(f, state).replace(/ +- id: b\n +status: \w+\n/, ''));
    assert.equal(owes(f), null);
  });
});

/** How many git calls with the word `word` in them `ask` made. */
function calls(f, word, ask) {
  const trace = path.join(f.outside, 'trace.json');
  process.env.GIT_TRACE2_EVENT = trace;
  try { ask(); } finally { delete process.env.GIT_TRACE2_EVENT; }
  const lines = fs.existsSync(trace) ? fs.readFileSync(trace, 'utf8').split('\n') : [];
  fs.rmSync(trace, { force: true });
  return lines.filter((line) => line.includes('"event":"start"') && line.includes(`"${word}"`)).length;
}
/** How often `ask` held a diff to a hash. */
const hashed = (f, ask) => calls(f, '--binary', ask);

test('the search for the commit that was walked hashes no commit that holds another path of the diff otherwise, and a host that proves nothing hashes none', (t) => {
  const f = walked(t);
  for (const id of ['TC-3', 'TC-10', 'TC-20']) {
    f.write(REGISTRY, quit(held(f), id));
    f.write('a.cjs', `${held(f, 'a.cjs')}${id}\n`);
    f.land(REGISTRY, 'a.cjs');
  }
  let at;
  assert.equal(hashed(f, () => { at = proofAtHead(f.root, 'alpha', 'a'); }), 1, 'HEAD\'s own');
  assert.deepEqual([at.state, at.cases], ['stale', undefined]);
  // Back to the source that was walked: the registry alone is another, and a commit is held to the proof again.
  f.write('a.cjs', SOURCE.replace('one', 'first'));
  f.land('a.cjs');
  assert.equal(hashed(f, () => { at = proofAtHead(f.root, 'alpha', 'a'); }), 2);
  assert.deepEqual([at.state, at.cases.files], ['stale', [REGISTRY]]);
  const { real_app: proves, ...config } = lib.readConfig(f.root);
  assert.ok(proves.prove);
  assert.equal(hashed(f, () => assert.deepEqual(refuseUnproven(f.root, ['a'], {}, config), [])), 0);
});
