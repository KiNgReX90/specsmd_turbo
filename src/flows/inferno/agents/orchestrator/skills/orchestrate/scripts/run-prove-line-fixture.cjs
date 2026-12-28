'use strict';

// A base and an intent branch cut from it with a registry of cases in both, for the tests that ask `ownCasesHold` whose a case is once
// an item was walked: run-prove-line.test.cjs, and run-prove-moved.test.cjs where the registry or its cases have another name by then.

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

/** A clone of the intent branch, `depth` as `--depth` has it or whole, with the commit tagged `start` in it. */
function clone(h, ...depth) {
  const tree = path.join(path.dirname(h.root), `clone${depth.join('')}`);
  h.git('clone', '-q', ...depth, '--branch', 'intent', '--no-single-branch', `file://${h.root}`, tree);
  h.git('-C', tree, 'fetch', '-q', ...depth, 'origin', 'tag', 'start');
  return tree;
}

/**
 * A test of each of `shapes`: what happens between the item's start and its walk, which returns a start of its own where that is not
 * where the intent began, the parts that are the item's then, and what `host` takes for it.
 */
function each(shapes) {
  for (const [name, [between, expected, options]] of Object.entries(shapes)) {
    test(`${name}: the item's own`, (t) => {
      const h = host(t, options);
      const start = h.head();
      const given = between(h);
      assert.deepEqual(h.own(given || start), expected);
    });
  }
}

module.exports = { CONFIG, FILE, MOVED, OPENER, OTHER, PLAN, SPEC, block, clone, config, each, first, host, last, recased };
