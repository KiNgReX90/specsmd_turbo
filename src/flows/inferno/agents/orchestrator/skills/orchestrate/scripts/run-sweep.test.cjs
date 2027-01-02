'use strict';

/**
 * A sweep (run-sweep.cjs): the stem of the words that carry a claim, held to every tracked line but those that can
 * never come clean.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { STATE, git, repo, write } = require('./review-fixture.cjs');
const { commandOf, hitsOf, patternProblem, sentenceProblem, sweepIn, sweepOf, timesIn } = require('./run-sweep.cjs');

const ALPHA = '.specs-inferno/intents/alpha';
const commit = (root, message) => {
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', message]);
  return git(root, ['rev-parse', 'HEAD']);
};
const at = (hits) => hits.map(({ file, line }) => `${file}:${line}`);

test('a pattern is the stem of a word, and a sentence, a sign or nothing is none', () => {
  for (const pattern of ['exploit', 'oldName', 'run-oracle-route.cjs', 'exploit\\|misus', '^REVIEW_', 'gift.card', '404', 'één']) assert.equal(patternProblem(pattern), null, pattern);
  for (const sentence of ['is being exploited', 'old  name', 'old\tname', 'old\\sname', 'old\\s*name', 'old[[:space:]]name', 'old[ -]name', 'old\nname']) {
    assert.match(patternProblem(sentence) || 'null', /is a sentence, and the same claim stands in other forms: take the stem of the word that carries it/, sentence);
  }
  for (const [pattern, why] of [['', /names no word/], ['...', /names no word/], [' ', /names no word/], ['-Xmx', /starts with a dash/], [undefined, /names no word/], [true, /names no word/]]) {
    assert.match(patternProblem(pattern) || 'null', why, String(pattern));
  }
});

test('a pattern that matches a sentence is one, in whatever sign it writes the space, and a stem with a loose end is none', () => {
  const { root } = repo({ files: {
    'docs/b.md': 'docs\nA fault that is being exploited is reported.\n', 'src/b.ts': 'const is_being = "actively exploited in it";\n',
    'docs/end.txt': 'one that they exploit \r\nthe parcel  was sent\n', 'docs/hard.md': 'Es wird\u00a0ausgenutzt.\n', 'src/one.min.js': `${'let a="exploited";'.repeat(40000)}\n`,
  } });
  const asked = (pattern, at = 'HEAD') => (patternProblem(pattern) === null ? sentenceProblem(root, pattern, 'alpha', () => [at]) : 'by its words');
  for (const [pattern, found, place] of [['is.being.exploited', 'is being exploited', 'docs/b.md:2'], ['being\\Wexploited', 'being exploited', 'docs/b.md:2'], ['is[[:punct:][:space:]]being', 'is being', 'docs/b.md:2'],
    ['misus\\|being.exploited', 'being exploited', 'docs/b.md:2'], ['parcel..was', 'parcel was', 'docs/end.txt:2'], ['wird.\\{1,2\\}ausgenutzt', 'wird ausgenutzt', 'docs/hard.md:1'], ['exploited.in.it', 'exploited in it', 'src/b.ts:1']]) {
    for (const at of ['HEAD', null]) {
      assert.equal(asked(pattern, at), `"${pattern}" is a sentence, since it matches "${found}" in ${place}, and the same claim stands in other forms: take the stem of the word that carries it`);
    }
  }
  // What one word of the match is hit by as well leaves no other form out.
  for (const stem of ['exploit', 'exploit\\|misus', 'exploit.', '.exploit', 'exploit\\(.\\|$\\)', 'exploit[^a-z]', '\\(being.\\)\\?exploited', 'being.exploited\\|exploit', 'exploit.*', 'is.being_', 'is_being', 'nowhere.at.all']) assert.equal(asked(stem), null, stem);
  assert.equal(git(root, ['status', '--porcelain']), '');
});

test('a sentence counts where a line does: not in a file of the ledger that quotes a fault, and in each commit that is asked', () => {
  const { root } = repo({ files: { [`${ALPHA}/reviews/a-one.yaml`]: 'evidence: it is being exploited\n', 'docs/b.md': 'docs\n' } });
  assert.equal(sentenceProblem(root, 'being.exploited', 'alpha', () => ['HEAD']), null);
  write(root, 'docs/b.md', 'it is being exploited\n');
  const before = commit(root, 'the claim');
  write(root, 'docs/b.md', 'docs\n');
  commit(root, 'taken out');
  assert.equal(sentenceProblem(root, 'being.exploited', 'alpha', () => ['HEAD']), null);
  assert.match(sentenceProblem(root, 'being.exploited', 'alpha', () => ['HEAD', before]) || 'null', /"being exploited" in docs\/b\.md:1/);
});

test('sweep: is read from the front matter of an item alone, and a list is no pattern', () => {
  const spec = (line) => `---\nid: a\n${line}\nstatus: pending\n---\n\n# Work Item\n\nsweep: other\n`;
  assert.equal(sweepIn(spec('sweep: exploit')), 'exploit');
  assert.equal(sweepIn(spec('sweep: "exploit\\\\|misus" # both')), 'exploit\\|misus');
  assert.equal(sweepIn(spec('sweep: 404')), '404');
  for (const none of ['mode: autopilot', 'sweep:', 'sweep: ""', 'sweep: []']) assert.equal(sweepIn(spec(none)), null, none);
  assert.match(patternProblem(sweepIn(spec('sweep: [exploit, misus]'))) || 'null', /lists several: put \\\| between them/);
  assert.equal(sweepIn('# Work Item\n\nsweep: other\n'), null);
  assert.equal(sweepIn(spec('sweep: exploit').replace(/\n/g, '\r\n')), 'exploit');
});

test('a file of the installed flow is no hit, and a file of the host that holds a block of the flow is one', () => {
  const FLOW = '.specsmd/inferno/agents/run.cjs';
  const files = { [FLOW]: { sha256: 'a' }, 'AGENTS.md': { sha256: 'b', block: 'inferno' } };
  const { root } = repo({ files: { [FLOW]: '// exploit\n', 'AGENTS.md': 'an exploit\n', '.specsmd/own.md': 'an exploit\n' } });
  const lock = '.specsmd/inferno/flow.lock';
  assert.deepEqual(at(hitsOf(root, 'exploit', 'HEAD')), ['.specsmd/inferno/agents/run.cjs:1', '.specsmd/own.md:1', 'AGENTS.md:1'], 'a lock that lists no file');
  write(root, lock, JSON.stringify({ flow: 'inferno', files: { ...files, 'docs/exploit.md': { sha256: 'c' } } }));
  assert.deepEqual(at(hitsOf(root, 'exploit')), ['.specsmd/own.md:1', 'AGENTS.md:1'], 'the lock itself is a file of the flow too');
  const tree = path.join(path.dirname(root), 'wt');
  git(root, ['worktree', 'add', '-q', '--detach', tree]);
  assert.deepEqual(at(hitsOf(tree, 'exploit', 'HEAD')), ['.specsmd/own.md:1', 'AGENTS.md:1'], 'a tree cut before the lock was committed asks the checkout the flow was installed in');
});

test('a sweep reads every tracked line of a commit in any case, and no binary, by the basic expression whatever the host sets', () => {
  const { root } = repo({ files: { 'docs/one é.md': 'one\nIt is being Exploited.\n', 'src/c.ts': 'const x = "an exploit";\n  // exploits(all)\n', 'logo.bin': 'exploit\0\n' } });
  const before = git(root, ['rev-parse', 'HEAD']);
  for (const [key, value] of [['grep.patternType', 'perl'], ['grep.column', 'true'], ['grep.lineNumber', 'false'], ['color.ui', 'always']]) git(root, ['config', key, value]);
  write(root, 'src/c.ts', 'nothing\n');
  write(root, 'src/new.ts', 'an exploit nobody added\n');
  assert.deepEqual(hitsOf(root, 'exploit', 'HEAD'), [
    { file: 'docs/one é.md', line: 2, text: 'It is being Exploited.' },
    { file: 'src/c.ts', line: 1, text: 'const x = "an exploit";' }, { file: 'src/c.ts', line: 2, text: '  // exploits(all)' }]);
  assert.deepEqual(at(hitsOf(root, 'exploits(all)', 'HEAD')), ['src/c.ts:2'], 'a bracket is a sign of its own in a basic expression');
  assert.deepEqual(at(hitsOf(root, 'an exploit"\\|Exploited', 'HEAD')), ['docs/one é.md:2', 'src/c.ts:1']);
  assert.deepEqual(at(hitsOf(root, 'exploit')), ['docs/one é.md:2', 'src/new.ts:1'], 'the tree as it stands, a file nobody added too');
  assert.deepEqual(hitsOf(root, 'nowhere', 'HEAD'), []);
  assert.throws(() => hitsOf(root, 'exploit\\(', 'HEAD'), { code: 'BAD_SWEEP', message: /git grep does not read "exploit\\\("/ });
  commit(root, 'taken out');
  assert.deepEqual(at(hitsOf(root, 'an exploit', before)), ['src/c.ts:1'], 'by the commit and not by the tree');
});

test('a line counts whatever signs end it or stand in it, and its text comes without the one of its end', () => {
  const { root } = repo({ files: { 'src/crlf.txt': 'one\r\nit is exploited\r\n', 'src/cr.txt': 'one\rexploit\n', 'src/page.json': '{"a":"one\u2028exploit\u2029two"}\n' } });
  assert.deepEqual(hitsOf(root, 'exploit', 'HEAD'), [
    { file: 'src/cr.txt', line: 1, text: 'one\rexploit' }, { file: 'src/crlf.txt', line: 2, text: 'it is exploited' },
    { file: 'src/page.json', line: 1, text: '{"a":"one\u2028exploit\u2029two"}' }]);
  assert.deepEqual(at(hitsOf(root, 'exploit')), ['src/cr.txt:1', 'src/crlf.txt:2', 'src/page.json:1'], 'the tree as it stands');
});

test('the plan of the item\'s own intent is swept, that of another open one stands beside it, and what can never come clean is neither', () => {
  const line = 'the claim that it is exploited\n';
  const closed = STATE.replace('intents:\n', 'intents:\n  - id: gone\n    title: "Gone"\n    status: completed\n    base_branch: main\n    depends_on_intents: []\n    work_items: []\n');
  const files = [`${ALPHA}/brief.md`, `${ALPHA}/decisions.md`, `${ALPHA}/reviews/a-one.yaml`, `${ALPHA}/reviews/quality/a-one.yaml`, `${ALPHA}/review.yaml`, `${ALPHA}/scan.yaml`,
    `${ALPHA}/notes/a-one.yaml`, `${ALPHA}/evidence/log.md`, `${ALPHA}/causes/a-one.yaml`, `${ALPHA}/found/a-one.yaml`, '.specs-inferno/causes.log', '.specs-inferno/halt-notes/a-one.md', '.specs-inferno/intents/gone/brief.md', '.specs-inferno/archive/intents/old/brief.md',
    '.specs-inferno/standards/legal.md', 'docs/c.md', '.specs-inferno/intents/beta/brief.md', '.specs-inferno/intents/beta/reviews/b-one.yaml'];
  const { root } = repo({ state: closed, files: Object.fromEntries(files.map((file) => [file, line])) });
  const spec = path.join(root, ALPHA, 'work-items/a-one.md');
  write(root, `${ALPHA}/brief.md`, `# Intent\n\n${line}`);
  write(root, `${ALPHA}/work-items/a-one.md`, `${fs.readFileSync(spec, 'utf8').replace('status: pending\n', 'status: pending\nsweep: exploit\n')}\n${line}`);
  write(root, '.specs-inferno/state.yaml', `${closed}# ${line}`);
  commit(root, 'the claim stands everywhere');
  const end = fs.readFileSync(spec, 'utf8').split('\n').length - 1;
  assert.deepEqual(at(sweepOf(root, 'exploit', 'HEAD', 'alpha').beside), ['.specs-inferno/intents/beta/brief.md:1']);
  assert.deepEqual(at(hitsOf(root, 'exploit', 'HEAD', 'alpha')),
    [`${ALPHA}/brief.md:3`, `${ALPHA}/decisions.md:1`, `${ALPHA}/work-items/a-one.md:${end}`, '.specs-inferno/standards/legal.md:1', 'docs/c.md:1']);
});

test('the command a line prints is one a shell runs as the script does', () => {
  assert.equal(commandOf('exploit'), "git grep -n -i 'exploit'");
  assert.equal(commandOf("it's"), "git grep -n -i 'it'\\''s'");
});

test('how often a stem stands in a text is read as a sweep reads a line', () => {
  const { root } = repo();
  for (const [pattern, text, times] of [['exploit', 'Exploited, and exploits.', 2], ['exploit\\|missbrauch', 'Missbraucht', 1], ['exploit', '', 0], ['a.c', 'abc', 1], ['a+', 'aa', 0], ['exploit', 'line one\nexploit', 1]]) {
    assert.equal(timesIn(root, pattern, text), times, `${pattern} in ${text}`);
  }
  assert.equal(git(root, ['status', '--porcelain']), '', 'nothing is left in the tree');
});
