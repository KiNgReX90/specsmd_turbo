'use strict';

// Whose a case of a registry is once an item was walked: `ownCasesHold` asked for every part of the registry over each shape a
// line can take between the item's start and its walk. What a commit of that line changed itself is the item's, and so is a case
// its spec names. What only the base wrote and a fold brought in is not. The walk itself, with a proof on record: run-prove-cases.test.cjs.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { ownCasesHold } = require('./run-review-hash.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const FILE = 'plans/CASES.md';
const MOVED = 'plans/all/CASES.md';
const OTHER = 'plans/OTHER.md';
const SPEC = '.specs-inferno/intents/alpha/work-items/a.md';
const OPENER = '^### (TC-\\d+)';
const CONFIG = '.specs-inferno/config.yaml';
const config = (file, opener) => `cases:\n  files:\n    - path: ${file}\n      case: '${opener}'\n`;
const IDENTITY = ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', '-c', 'maintenance.auto=false'];
const block = (id, step = 'Open') => `### ${id} A case\n1. ${step}.\n2. Read.\n3. Save.\n4. Close.\n`;
const PLAN = `Read this first.\n\n${['TC-1', 'TC-2', 'TC-3', 'TC-4', 'TC-5'].map((id) => block(id)).join('\n')}\n## Hand checks\n\n- look\n`;
/** `text` with the line `was` of the case `id` reading `now`. */
const recased = (text, id, now, was = '1\\. [^\\n]*') => {
  const next = text.replace(new RegExp(`(### ${id} [^#]*?)${was}`), `$1${now}`);
  assert.notEqual(next, text, `${id} holds no ${was}`);
  return next;
};
/** The first step of each case of `ids` reworded, and its last one. */
const first = (text, step, ...ids) => ids.reduce((so, id) => recased(so, id, `1. ${step}.`), text);
const last = (text, step, ...ids) => ids.reduce((so, id) => recased(so, id, `4. ${step}.`, '4\\. [^\\n]*'), text);

/**
 * A base and an intent branch cut from it, the registry in both, and one item whose spec names TC-2. `named` are the openers the
 * config lists it under, `file` its path by the walk, and `crlf` writes it with CRLF line ends. `more` are files beside it.
 */
function host(t, { plan = PLAN, named = [OPENER], file: registry = FILE, crlf = false, more = {} } = {}) {
  const dir = tempDir('inferno-prove-line-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const [root, base] = [path.join(dir, 'intent'), path.join(dir, 'base')];
  const git = (cwd, ...args) => execFileSync('git', [...IDENTITY, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (cwd, files) => {
    for (const [file, body] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      writeFile(path.join(cwd, file), crlf && file === FILE ? body.replace(/\n/g, '\r\n') : body);
    }
    git(cwd, 'add', '-A');
  };
  const commit = (cwd, files) => {
    write(cwd, files);
    git(cwd, 'commit', '-qm', 'work');
    return git(cwd, 'rev-parse', 'HEAD');
  };
  fs.mkdirSync(base);
  git(base, 'init', '-q', '-b', 'main');
  commit(base, { 'app.js': 'one\n', ...(plan === null ? {} : { [FILE]: plan }), [SPEC]: `---\nid: a\nintent: alpha\n---\nIt walks TC-2.\n`, ...more });
  git(base, 'worktree', 'add', '-q', '-b', 'intent', root);
  const item = { id: 'a' };
  const context = { intent: { id: 'alpha', items: [item] }, items: [item], config: { delivery: { base_branch: 'main' }, cases: { files: named.map((one) => ({ path: registry, case: one })) } } };
  const h = {
    root,
    /** Cases asked of besides those that PLAN and HEAD hold. */
    asked: [],
    git: (...args) => git(root, ...args),
    baseGit: (...args) => git(base, ...args),
    head: () => git(root, 'rev-parse', 'HEAD'),
    text: (file = registry) => `${git(root, 'show', `HEAD:${file}`)}\n`.replace(/\r/g, ''),
    line: (body, file = FILE) => commit(root, { [file]: body }),
    base: (body, file = FILE) => commit(base, { [file]: body }),
    /** A commit that writes `files` and removes `gone`, on the base, or on the line with `own`. */
    recast(files, gone = [], own = false) {
      for (const file of gone) fs.rmSync(path.join(own ? root : base, file));
      return commit(own ? root : base, files);
    },
    /** The base folded in, resolved by a hand to `body` where one is given, the registry's or each file's, whatever git made of it. */
    fold(body, ref = 'main') {
      if (body === undefined) {
        git(root, 'merge', '-q', '--no-edit', ref);
        return;
      }
      try { git(root, 'merge', '-q', '--no-ff', '--no-commit', ref); } catch (error) { assert.match(String(error.stdout), /CONFLICT/); }
      write(root, typeof body === 'string' ? { [FILE]: body } : body);
      git(root, 'commit', '-q', '-m', 'the base folded in, resolved');
    },
    /** Takes an object out of the repository. */
    lose: (id) => fs.rmSync(path.join(git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'objects', id.slice(0, 2), id.slice(2))),
    holds: (from, at, tree = root) => ownCasesHold(tree, context, registry, from, at),
    /** The parts whose next change voids a walk of HEAD by an item that started at `from`: the cases the base or HEAD holds, and the lines outside every one as ''. */
    own(from) {
      const at = h.head();
      const text = h.text();
      const ids = [...new Set([...h.asked, ...[...`${PLAN}${text}`.matchAll(/^### (TC-\d+)/gm)].map(([, id]) => id)])].sort();
      const moved = (id) => (id === '' ? text.replace(/^Read [^\n]*/, 'Read that.') : new RegExp(`### ${id} `).test(text) ? recased(text, id, '2. Look.', '2\\. [^\\n]*') : `${text}\n${block(id)}`);
      assert.equal(h.holds(from, at), true, 'nothing moved yet');
      return ['', ...ids].filter((id) => {
        const next = moved(id);
        assert.notEqual(next, text);
        h.line(next, registry);
        const held = h.holds(from, at);
        git(root, 'reset', '-q', '--hard', at);
        return !held;
      });
    },
  };
  return h;
}

/** Each shape as what happens between the item's start and its walk, which returns a start of its own where that is not where the intent began, the parts that are the item's then, and what `host` takes for it. */
const SHAPES = {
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

  // The registry under another name by the walk than at the start.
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
};

/** A clone of the intent branch, `depth` as `--depth` has it or whole, with the commit tagged `start` in it. */
function clone(h, ...depth) {
  const tree = path.join(path.dirname(h.root), `clone${depth.join('')}`);
  h.git('clone', '-q', ...depth, '--branch', 'intent', '--no-single-branch', `file://${h.root}`, tree);
  h.git('-C', tree, 'fetch', '-q', ...depth, 'origin', 'tag', 'start');
  return tree;
}

for (const [name, [between, expected, options]] of Object.entries(SHAPES)) {
  test(`${name}: the item's own`, (t) => {
    const h = host(t, options);
    const start = h.head();
    const given = between(h);
    assert.deepEqual(h.own(given || start), expected);
  });
}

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

// Each object lost as what names it once `two` is in app.js, and the path the registry has by the walk.
for (const [name, [object, file]] of Object.entries({
  'a commit': ['HEAD^{tree}', FILE], 'the registry of a commit': [`HEAD:${FILE}`, FILE], 'another file of a commit, once the base renamed the registry,': ['HEAD:app.js', MOVED],
})) {
  test(`a line with ${name} git cannot read lets no case go`, (t) => {
    const h = host(t, { file });
    const from = h.head();
    h.recast({ 'app.js': 'two\n', [FILE]: first(PLAN, 'Start', 'TC-1') }, [], true);
    const lost = h.git('rev-parse', object);
    h.line('three\n', 'app.js');
    h.recast({ [file]: first(PLAN, 'Begin', 'TC-5') }, file === FILE ? [] : [FILE]);
    h.fold();
    const at = h.line('four\n', 'app.js');
    h.line(recased(h.text(), 'TC-5', '2. Look.', '2\\. [^\\n]*'), file);
    assert.equal(h.holds(from, at), true);
    h.lose(lost);
    assert.equal(h.holds(from, at), false);
  });
}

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
