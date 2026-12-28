'use strict';

// Whose a case of a registry is once an item was walked: `ownCasesHold` asked for every part of the registry over each shape a
// line can take between the item's start and its walk. What a commit of that line changed itself is the item's, and so is a case
// its spec names. What only the base wrote and a fold brought in is not. A registry or a case under another name by the walk:
// run-prove-moved.test.cjs. The walk itself, with a proof on record: run-prove-cases.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { FILE, OPENER, PLAN, SPEC, block, clone, each, first, host, last, recased } = require('./run-prove-line-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

each({
  'nothing but its own commit': [(h) => { h.line(first(PLAN, 'Start', 'TC-1')); }, ['TC-1', 'TC-2']],
  'a clean fold behind its own commit': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.base(first(PLAN, 'Begin', 'TC-4').replace('first.', 'now.'));
    h.fold();
  }, ['TC-1', 'TC-2']],
  'a fold resolved by hand that took the base\'s side whole': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    const theirs = first(PLAN, 'Begin', 'TC-1', 'TC-4');
    h.base(theirs);
    h.fold(theirs);
  }, ['TC-1', 'TC-2']],
  'a fold resolved by hand that took the line\'s side whole, over a case an earlier fold had brought': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.base(first(PLAN, 'Begin', 'TC-4', 'TC-5'));
    h.fold();
    h.base(last(first(PLAN, 'Begin', 'TC-1', 'TC-4', 'TC-5'), 'Quit', 'TC-4'));
    h.fold(h.text());
  }, ['TC-1', 'TC-2', 'TC-4']],
  'a fold the hand kept one case of the line in, beside what it took over': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4', 'TC-5'));
    h.fold();
    h.line(first(h.text(), 'Start', 'TC-1'));
    const theirs = last(first(PLAN, 'Begin', 'TC-1', 'TC-4', 'TC-5'), 'Quit', 'TC-4', 'TC-5', 'TC-3');
    h.base(theirs);
    h.fold(last(first(theirs, 'Start', 'TC-1'), 'Close', 'TC-4'));
  }, ['TC-1', 'TC-2', 'TC-4']],
  'a fold of a branch that had folded the base itself': [(h) => {
    h.git('checkout', '-q', '-b', 'side');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.line('two\n', 'side.js');
    h.fold();
    h.git('checkout', '-q', 'intent');
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.fold(undefined, 'side');
  }, ['TC-1', 'TC-2', 'TC-4']],
  'a fold of the base that had taken a branch in': [(h) => {
    h.baseGit('checkout', '-q', '-b', 'request');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.baseGit('checkout', '-q', 'main');
    h.baseGit('merge', '-q', '--no-ff', '--no-edit', 'request');
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.fold();
  }, ['TC-1', 'TC-2']],
  'a fast-forward to the base': [(h) => {
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
    h.line(first(h.text(), 'Start', 'TC-1'));
  }, ['TC-1', 'TC-2', 'TC-4']],
  'a sibling\'s commit on the same case, and on one of its own': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.line(last(first(PLAN, 'Start', 'TC-1', 'TC-3'), 'Quit', 'TC-1'));
  }, ['TC-1', 'TC-2', 'TC-3']],
  'a case it renamed, and one it moved': [(h) => {
    h.line(PLAN.replace('### TC-3 ', '### TC-9 ').replace(`${block('TC-4')}\n`, '').replace('## Hand', `${block('TC-4')}\n## Hand`));
  }, ['TC-2', 'TC-3', 'TC-9']],
  'a case it deleted, and one the base deleted': [(h) => {
    h.line(PLAN.replace(`${block('TC-1')}\n`, ''));
    h.base(PLAN.replace(`${block('TC-4')}\n`, ''));
    h.fold();
  }, ['TC-1', 'TC-2']],
  'a case a fold brought that a commit behind it renamed': [(h) => {
    h.base(PLAN.replace('## Hand', `${block('TC-9')}\n## Hand`));
    h.line('two\n', 'app.js');
    h.fold();
    h.line(h.text().replace('### TC-9 ', '### TC-8 '));
  }, ['TC-2', 'TC-8']],
  'the lines outside every case, by its own hand': [(h) => {
    h.line(PLAN.replace('- look', '- look twice'));
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
  }, ['', 'TC-2']],
  'a change of its own that it took back before the walk': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1', 'TC-3'));
    h.line(first(PLAN, 'Start', 'TC-3'));
  }, ['TC-2', 'TC-3']],
  'a fold it took back, and the base\'s case it then wrote itself': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4', 'TC-5'));
    h.fold();
    h.git('revert', '--no-edit', '-m', '1', 'HEAD');
    h.line(first(PLAN, 'Begin', 'TC-4'));
  }, ['TC-2', 'TC-4']],
  'a merge of the base that a hand amended': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
    writeFile(path.join(h.root, FILE), first(h.text(), 'Start', 'TC-3'));
    h.git('commit', '-qa', '--amend', '--no-edit');
  }, ['TC-2', 'TC-3']],
  'a fold of the base as origin holds it, ahead of the branch here': [(h) => {
    h.line('two\n', 'app.js');
    const was = h.baseGit('rev-parse', 'HEAD');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.baseGit('update-ref', 'refs/remotes/origin/main', 'HEAD');
    h.baseGit('reset', '-q', '--hard', was);
    h.fold(undefined, 'origin/main');
  }, ['TC-2']],
  'a fold of a base that was rewritten since': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
    h.baseGit('commit', '-q', '--amend', '-m', 'the same, written anew');
  }, ['TC-2', 'TC-4']],
  'a squash of the base': [(h) => {
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.git('merge', '-q', '--squash', 'main');
    h.git('commit', '-qm', 'the base as one commit');
  }, ['TC-2', 'TC-4']],
  'a start that was amended away': [(h) => {
    const from = h.line('two\n', 'app.js');
    h.git('commit', '-q', '--amend', '-m', 'the same, written anew');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
    return from;
  }, ['TC-2', 'TC-4']],
  'a case that was a sibling\'s before the start, which git merged with the base\'s change by itself': [(h) => {
    const from = h.line(first(PLAN, 'Start', 'TC-3'));
    h.base(last(PLAN, 'Quit', 'TC-3'));
    h.fold();
    return from;
  }, ['TC-2']],
  'a case that was a sibling\'s before the start, where a hand then took the base\'s side': [(h) => {
    const from = h.line(first(PLAN, 'Start', 'TC-3'));
    h.base(first(PLAN, 'Begin', 'TC-3', 'TC-4'));
    h.fold(first(PLAN, 'Begin', 'TC-3', 'TC-4'));
    return from;
  }, ['TC-2', 'TC-3']],
  'a case that was a sibling\'s before the start, which a hand merged with the base\'s change of the next line': [(h) => {
    const from = h.line(first(PLAN, 'Start', 'TC-3'));
    const theirs = (text) => recased(text, 'TC-3', '2. Skim.', '2\\. [^\\n]*');
    h.base(theirs(PLAN));
    h.fold(theirs(first(PLAN, 'Start', 'TC-3')));
    return from;
  }, ['TC-2', 'TC-3']],
  'a line whose start lies before a rebase': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.base(last(PLAN, 'Quit', 'TC-4'));
    h.git('rebase', '-q', 'main');
  }, ['TC-1', 'TC-2', 'TC-4']],
  'a merge with the two sides the other way round': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.base(last(PLAN, 'Quit', 'TC-4'));
    h.git('checkout', '-q', '--detach', 'main');
    h.git('merge', '-q', '--no-edit', 'intent');
    h.git('checkout', '-q', '-B', 'intent');
  }, ['TC-1', 'TC-2', 'TC-4']],
  'a registry the base made and one fold brought, behind a merge from before it': [(h) => {
    h.git('checkout', '-q', '-b', 'side');
    h.line('one\n', 'side.js');
    h.git('checkout', '-q', 'intent');
    h.line('two\n', 'app.js');
    h.fold(undefined, 'side');
    h.base(PLAN);
    h.fold();
    h.line(first(PLAN, 'Start', 'TC-1'));
  }, ['TC-1', 'TC-2'], { plan: null }],
  'a registry the item made': [(h) => {
    h.line(PLAN);
    h.line(first(PLAN, 'Start', 'TC-1'));
  }, ['', 'TC-1', 'TC-2', 'TC-3', 'TC-4', 'TC-5'], { plan: null }],
  'a registry with no case at the start, which the item gave its first one after the base had changed the lines there': [(h) => {
    h.line('two\n', 'app.js');
    h.base('Read this now.\n');
    h.fold();
    h.line(`Read this now.\n\n${block('TC-1')}`);
  }, ['TC-1', 'TC-2'], { plan: 'Read this first.\n' }],
  'a path under two openers': [(h) => {
    h.line(first(PLAN, 'Start', 'TC-1'));
    h.base(first(PLAN, 'Begin', 'TC-4', 'TC-2'));
    h.fold();
  }, ['TC-1', 'TC-2'], { named: ['^## (Hand)', OPENER] }],
  'a case a fold brought that the item named in its spec after it': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4', 'TC-5'));
    h.fold();
    h.line(h.git('show', `HEAD:${SPEC}`).replace('TC-2', 'TC-4'), SPEC);
  }, ['TC-4']],
  'a registry with CRLF line ends': [(h) => {
    h.line(first(PLAN, 'Start\r', 'TC-1').replace('\r.', '.'));
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
  }, ['TC-1', 'TC-2'], { crlf: true }],
  'a registry whose opener ends at the line end, written with CRLF': [(h) => {
    h.line('two\n', 'app.js');
    h.base(first(PLAN, 'Begin', 'TC-4'));
    h.fold();
  }, ['TC-2'], { crlf: true, named: ['^### (TC-\\d+) A case$'] }],
});

test('a line that a shallow clone cuts owes the walk of a case a fold brought, which a whole clone of it lets go', (t) => {
  const h = host(t);
  const from = h.head();
  h.git('tag', 'start');
  h.line(first(PLAN, 'Start', 'TC-1'));
  h.base(first(PLAN, 'Begin', 'TC-4'));
  h.fold();
  const at = h.line('two\n', 'app.js');
  h.line(recased(h.text(), 'TC-4', '2. Look.', '2\\. [^\\n]*'));
  assert.deepEqual([h.holds(from, at, clone(h)), h.holds(from, at, clone(h, '--depth=2'))], [true, false]);
});

test('a fold whose base side a shallow clone cuts lets no case go that a hand may have kept there', (t) => {
  const h = host(t);
  const from = h.head();
  h.git('tag', 'start');
  h.line(first(PLAN, 'Start', 'TC-1'));
  h.base(first(PLAN, 'Begin', 'TC-4'));
  h.fold();
  for (const step of ['two', 'three', 'four', 'five', 'six', 'seven']) h.base(`${step}\n`, 'app.js');
  h.base(last(first(PLAN, 'Begin', 'TC-1', 'TC-4'), 'Quit', 'TC-4'));
  h.fold(h.text());
  const at = h.head();
  h.line(recased(h.text(), 'TC-4', '2. Look.', '2\\. [^\\n]*'));
  const cut = clone(h, '--depth=5');
  const read = (tree, ...args) => h.git('-C', tree, 'rev-list', '--count', ...args);
  assert.deepEqual([read(cut, '--first-parent', `${from}..HEAD`), read(cut, 'HEAD') < read(h.root, 'HEAD')], [read(h.root, '--first-parent', `${from}..HEAD`), true], 'the line is whole there, and the base is not');
  assert.deepEqual([h.holds(from, at), h.holds(from, at, cut)], [false, false]);
});
