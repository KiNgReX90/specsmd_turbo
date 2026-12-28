'use strict';

// As run-prove-line.test.cjs, where the registry has another name by the walk than at the item's start, or a case another number: what
// a commit of the line changed under the old one is the item's under the new one too, and what nobody on it touched is the base's.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, FILE, MOVED, OPENER, OTHER, PLAN, block, clone, config, each, first, host, last, recased } = require('./run-prove-line-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

/** A registry of one case for each of `names`, numbered in that order. */
const told = (...names) => `Read this first.\n\n${names.map((name, at) => `### TC-${at + 1} The ${name}\n${['Open', 'Read', 'Save', 'Close'].map((step, n) => `${n + 1}. ${step} the ${name}.\n`).join('')}`).join('\n')}`;
/** What the base did, folded in under the name the registry had, and under one it got in the same commit. */
const under = (name, change, expected, options = {}) => Object.fromEntries([[FILE, ''], [MOVED, ', the registry renamed with it']].map(([file, more]) => [`${name}${more}`, [(h) => {
  const { from, theirs } = change(h);
  h.recast({ [file]: theirs }, file === FILE ? [] : [FILE]);
  h.fold();
  return from;
}, expected, { ...options, file }]]));

each({
  'a case it changed and one it deleted before the base renamed the registry': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1').replace(`${block('TC-3')}\n`, ''));
    // A module of another repository, whose commit is no object of this one.
    h.git('update-index', '--add', '--cacheinfo', `160000,${'1'.repeat(40)},vendor`);
    h.git('commit', '-qm', 'a module in');
    h.git('rm', '-q', '--cached', 'vendor');
    h.git('commit', '-qm', 'and out');
    h.base(first(PLAN, 'Begin', 'TC-5'));
    h.recast({ [MOVED]: first(PLAN, 'Begin', 'TC-5') }, [FILE]);
    h.fold();
  }, ['TC-1', 'TC-2', 'TC-3'], { file: MOVED }],
  'the lines outside every case, changed before the base renamed the registry': [(h) => {
    h.line(PLAN.replace('- look', '- look twice'));
    h.recast({ [MOVED]: PLAN }, [FILE]);
    h.fold();
  }, ['', 'TC-2'], { file: MOVED, more: { [CONFIG]: 'cases\n  no yaml\n' } }],
  'a case it changed under each of the two names the registry had before': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.recast({ [OTHER]: PLAN }, [FILE]);
    h.fold();
    h.line(first(h.text(OTHER), 'Start', 'TC-3'), OTHER);
    h.recast({ [MOVED]: PLAN }, [OTHER]);
    h.fold();
  }, ['TC-1', 'TC-2', 'TC-3'], { file: MOVED }],
  'a rename the base folded in, resolved by a hand that took the base\'s side': [(h) => {
    h.recast({ [FILE]: first(PLAN, 'Start', 'TC-1'), 'app.js': 'two\n' }, [], true);
    const theirs = first(PLAN, 'Begin', 'TC-1', 'TC-4');
    h.recast({ [MOVED]: theirs, 'app.js': 'three\n' }, [FILE]);
    h.fold({ [MOVED]: theirs, 'app.js': 'two and three\n' });
  }, ['TC-1', 'TC-2'], { file: MOVED }],
  'a rename the base folded in, where the hand changed a case of its own accord': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    const theirs = first(PLAN, 'Begin', 'TC-1', 'TC-4');
    h.recast({ [MOVED]: theirs }, [FILE]);
    h.fold({ [MOVED]: last(theirs, 'Quit', 'TC-5') });
  }, ['TC-1', 'TC-2', 'TC-5'], { file: MOVED }],
  'a case a hand wrote in a fold before the one that renamed the registry': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold(last(first(PLAN, 'Begin', 'TC-4'), 'Quit', 'TC-5'));
    h.recast({ [MOVED]: first(PLAN, 'Begin', 'TC-4') }, [FILE]);
    h.fold();
  }, ['TC-2', 'TC-5'], { file: MOVED }],
  'a fold that a hand left as the line was, before the one that renamed the registry': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold(PLAN);
    h.recast({ [MOVED]: first(PLAN, 'Begin', 'TC-4') }, [FILE]);
    h.fold();
  }, ['TC-2', 'TC-4'], { file: MOVED }],
  'a case it numbered anew before the base renamed the registry, and one of the start it deleted': [(h) => {
    h.line(PLAN.replace('## Hand', `${block('TC-9')}\n## Hand`));
    h.line(PLAN.replace('## Hand', `${block('TC-8')}\n## Hand`));
    h.line(h.text(FILE).replace(`${block('TC-3')}\n`, ''));
    h.recast({ [MOVED]: PLAN }, [FILE]);
    h.fold();
    // Another intent's case under the number it gave up is not the item's.
    h.asked = ['TC-9'];
  }, ['TC-2', 'TC-3', 'TC-8'], { file: MOVED }],
  'a registry it renamed itself, with a case changed in the same commit': [(h) => {
    h.recast({ [MOVED]: first(PLAN, 'Start', 'TC-1') }, [FILE], true);
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
  }, ['TC-1', 'TC-2'], { file: MOVED }],
  'a registry it renamed itself, where a hand then kept the line\'s side of what the base changed under the old name': [(h) => {
    h.recast({ [MOVED]: first(PLAN, 'Start', 'TC-1') }, [FILE], true);
    h.base(last(first(PLAN, 'Begin', 'TC-1', 'TC-4'), 'Quit', 'TC-5'));
    h.fold({ [MOVED]: last(first(PLAN, 'Start', 'TC-1'), 'Quit', 'TC-5') });
  }, ['TC-1', 'TC-2', 'TC-4'], { file: MOVED }],
  'a registry the base split, where a hand took the base\'s side of both': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    const [rest, part] = [[2, 3, 4], [1, 5]].map((ids) => `Read this first.\n\n${ids.map((id) => block(`TC-${id}`)).join('\n')}`);
    h.recast({ [FILE]: rest, [MOVED]: part });
    h.fold({ [FILE]: rest, [MOVED]: part });
  }, ['TC-1', 'TC-2'], { file: MOVED }],
  'a registry the base merged into another, where a hand took the base\'s side': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1').replace(`${block('TC-3')}\n`, ''));
    const both = `${PLAN}\n${block('TC-11')}`;
    h.recast({ [MOVED]: both }, [FILE]);
    try { h.git('merge', '-q', '--no-ff', '--no-commit', 'main'); } catch (error) { assert.match(String(error.stdout), /CONFLICT/); }
    fs.rmSync(path.join(h.root, FILE), { force: true });
    h.line(both, MOVED);
  }, ['TC-1', 'TC-2', 'TC-3'], { file: MOVED, more: { [MOVED]: `Read that first.\n\n${block('TC-11')}` } }],
  'a case the base moved out and in again, changed where it stood in between': [(h) => {
    h.line('two\n', 'app.js');
    const rest = PLAN.replace(`${block('TC-4')}\n`, '').replace(`${block('TC-5')}\n`, '');
    const part = `${block('TC-4')}\n${block('TC-5')}`;
    h.recast({ [FILE]: rest, [OTHER]: part });
    h.fold();
    h.line(first(part, 'Start', 'TC-4'), OTHER);
    const theirs = { [FILE]: last(PLAN, 'Quit', 'TC-4', 'TC-5'), [OTHER]: 'Moved.\n' };
    h.recast(theirs);
    h.fold(theirs);
  }, ['TC-2', 'TC-4']],
  'a registry the base renamed and gave other headings, which the config opens otherwise since': [(h) => {
    h.line(last(PLAN, 'Quit', 'TC-1'));
    h.recast({ [MOVED]: PLAN.replace(/^### /gm, '#### '), [CONFIG]: config(MOVED, `^#${OPENER.slice(1)}`) }, [FILE]);
    h.fold();
  }, ['TC-1', 'TC-2'], { file: MOVED, named: [`^#${OPENER.slice(1)}`], more: { [CONFIG]: config(FILE, OPENER) } }],
  'a case that was a sibling\'s before the start, in a registry the base then renamed': [(h) => {
    const from = h.line(first(PLAN, 'Start', 'TC-3'));
    h.recast({ [MOVED]: PLAN }, [FILE]);
    h.fold();
    h.line('two\n', 'app.js');
    return from;
  }, ['TC-2'], { file: MOVED }],
  'two cases that were a sibling\'s before the start, one of which a hand gave up for the base\'s in the fold of the rename': [(h) => {
    const from = h.line(first(PLAN, 'Start', 'TC-1', 'TC-3'));
    const theirs = first(PLAN, 'Begin', 'TC-1', 'TC-4');
    h.recast({ [MOVED]: theirs }, [FILE]);
    h.fold({ [MOVED]: first(theirs, 'Start', 'TC-3') });
    return from;
  }, ['TC-1', 'TC-2'], { file: MOVED }],
  'a registry the base renamed and gave other headings, where a hand took the base\'s side of a case the item changed': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    const theirs = { [MOVED]: first(PLAN, 'Begin', 'TC-1').replace(/^### /gm, '#### '), [CONFIG]: config(MOVED, `^#${OPENER.slice(1)}`) };
    h.recast(theirs, [FILE]);
    h.fold(theirs);
  }, ['TC-1', 'TC-2'], { file: MOVED, named: [`^#${OPENER.slice(1)}`], more: { [CONFIG]: config(FILE, OPENER) } }],
  'a registry that got another name and other headings twice, with a case changed in between': [(h) => {
    const [once, twice] = ['####', '#####'].map((marks) => PLAN.replace(/^### /gm, `${marks} `));
    h.line('two\n', 'app.js');
    h.recast({ [OTHER]: once, [CONFIG]: config(OTHER, '^#### (TC-\\d+)') }, [FILE]);
    h.fold();
    h.line(last(once, 'Quit', 'TC-1'), OTHER);
    h.recast({ [MOVED]: twice, [CONFIG]: config(MOVED, '^##### (TC-\\d+)') }, [OTHER]);
    h.fold();
  }, ['TC-1', 'TC-2'], { file: MOVED, named: ['^##### (TC-\\d+)'], more: { [CONFIG]: config(FILE, OPENER) } }],

  // The case under another number by the walk.
  ...under('a case it changed that the base then numbered anew, beside one that only the base touched', (h) => {
    h.line(last(PLAN, 'Quit', 'TC-1'));
    return { theirs: PLAN.replace('### TC-1 ', '### TC-101 ').replace('### TC-4 ', '### TC-104 ') };
  }, ['TC-1', 'TC-101', 'TC-2']),
  ...under('a case it put in another order that the base then numbered anew', (h) => {
    h.line(PLAN.replace(/(### TC-1 [^#]*?)(2\. Read\.\n)(3\. Save\.\n)/, '$1$3$2'));
    return { theirs: PLAN.replace('### TC-1 ', '### TC-101 ') };
  }, ['TC-1', 'TC-101', 'TC-2']),
  ...under('a case it changed that got the number of the next one, as the base put a new one before them', (h) => {
    h.line(last(told('cart', 'card', 'order', 'bill'), 'Quit', 'TC-3'));
    return { theirs: told('door', 'cart', 'card', 'order', 'bill') };
  }, ['TC-2', 'TC-3', 'TC-4'], { plan: told('cart', 'card', 'order', 'bill') }),
  // The one a sibling had changed gets a new number with it, and nothing tells that apart from a change of the item's.
  ...under('a case it changed that got the number of one that a sibling had changed before the start', (h) => {
    const plan = last(told('cart', 'card', 'order', 'bill'), 'Quit', 'TC-4');
    const from = h.line(plan);
    h.line(last(plan, 'Quit the order', 'TC-3'));
    return { from, theirs: told('door', 'cart', 'card', 'order', 'bill') };
  }, ['TC-2', 'TC-3', 'TC-4', 'TC-5'], { plan: told('cart', 'card', 'order', 'bill') }),
  ...under('two cases that were a sibling\'s before the start, which git merged by itself with what the base made of them, one with the same change in it', (h) => ({
    from: h.line(first(PLAN, 'Start', 'TC-3', 'TC-5')),
    theirs: last(first(PLAN, 'Start', 'TC-5'), 'Quit', 'TC-3', 'TC-5'),
  }), ['TC-2']),
});

test('a rename on a base side that a shallow clone cuts lets no case go, since git merges nothing there', (t) => {
  const h = host(t, { file: MOVED });
  const from = h.head();
  h.git('tag', 'start');
  h.line('two\n', 'app.js');
  for (const step of ['two', 'three', 'four', 'five']) h.base(`${step}\n`, 'side.js');
  h.recast({ [MOVED]: PLAN }, [FILE]);
  h.fold();
  const at = h.head();
  h.line(recased(h.text(), 'TC-4', '2. Look.', '2\\. [^\\n]*'), MOVED);
  assert.deepEqual([h.holds(from, at, clone(h)), h.holds(from, at, clone(h, '--depth=4'))], [true, false]);
});

test('a git that writes no merge of two sides tells a case the line changed from one that a fold brought too', (t) => {
  const h = host(t, { file: MOVED });
  // A sibling's work of before the start, which the base has as it is.
  const from = h.line(first(PLAN, 'Start', 'TC-5'));
  h.line(first(PLAN, 'Start', 'TC-5', 'TC-1'));
  h.recast({ [MOVED]: first(first(PLAN, 'Start', 'TC-5'), 'Begin', 'TC-4').replace('### TC-3 ', '### TC-103 ') }, [FILE]);
  h.fold();
  const [was, bin] = [process.env.PATH, path.join(path.dirname(h.root), 'bin')];
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  fs.mkdirSync(bin);
  writeFile(path.join(bin, 'git'), `#!/bin/sh\n[ "$1" = merge-tree ] && exit 129\nexec '${real}' "$@"\n`, { mode: 0o755 });
  t.after(() => { process.env.PATH = was; });
  process.env.PATH = `${bin}${path.delimiter}${was}`;
  assert.deepEqual(h.own(from), ['TC-1', 'TC-2']);
});

// Each object lost as what names it once `two` is in app.js, and the path the registry has by the walk.
for (const [name, [object, file]] of Object.entries({
  'a commit': ['HEAD^{tree}', FILE], 'the registry of a commit': [`HEAD:${FILE}`, FILE], 'another file of a commit, once the base renamed the registry,': ['HEAD:app.js', MOVED],
  'a folder of a commit, once the base renamed the registry,': ['HEAD:lib', MOVED],
})) {
  test(`a line with ${name} git cannot read lets no case go`, (t) => {
    const h = host(t, { file });
    const from = h.head();
    h.recast({ 'app.js': 'two\n', 'lib/x.js': 'two\n', [FILE]: first(PLAN, 'Start', 'TC-1') }, [], true);
    const lost = h.git('rev-parse', object);
    h.recast({ 'app.js': 'three\n', 'lib/x.js': 'three\n' }, [], true);
    h.recast({ [file]: first(PLAN, 'Begin', 'TC-5') }, file === FILE ? [] : [FILE]);
    h.fold();
    const at = h.line('four\n', 'app.js');
    h.line(recased(h.text(), 'TC-5', '2. Look.', '2\\. [^\\n]*'), file);
    assert.equal(h.holds(from, at), true);
    h.lose(lost);
    assert.equal(h.holds(from, at), false);
  });
}

test('a file that only the base changed is not read for a case that stood in another one', (t) => {
  const h = host(t, { file: MOVED, more: { 'big.js': 'one\n' } });
  const from = h.head();
  h.line(first(PLAN, 'Start', 'TC-1'));
  h.recast({ [MOVED]: PLAN, 'big.js': 'two\n' }, [FILE]);
  h.fold();
  const at = h.head();
  h.line(recased(h.text(), 'TC-4', '2. Look.', '2\\. [^\\n]*'), MOVED);
  h.lose(h.git('rev-parse', 'HEAD:big.js'));
  assert.equal(h.holds(from, at), true);
});

test('a fold a hand resolved, of a merge base git cannot list, lets no case go', (t) => {
  const h = host(t, { file: MOVED, more: { 'lib/x.js': 'one\n' } });
  const lost = h.git('rev-parse', 'HEAD:lib');
  const from = h.line('two\n', 'lib/x.js');
  const theirs = first(PLAN, 'Begin', 'TC-5');
  h.recast({ [MOVED]: theirs }, [FILE]);
  h.fold({ [MOVED]: last(theirs, 'Quit', 'TC-4') });
  const at = h.head();
  h.line(recased(h.text(), 'TC-5', '2. Look.', '2\\. [^\\n]*'), MOVED);
  assert.equal(h.holds(from, at), true);
  h.lose(lost);
  assert.equal(h.holds(from, at), false);
});
