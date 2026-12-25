'use strict';

// `integrate --wait` ends with the last run of the tree. Where the start of a new one was refused, over a
// sibling's half-written file or a fold that conflicts, that was a run of an older commit, and nothing said so:
// its green stood for a commit no check ran on, and its red went to a builder who had corrected it. The wait
// opens with the commit the run read now, HEAD, and the call that starts it there.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const attribution = require('./run-attribution-fixture.cjs');
const { CONFIG, INTENT_TREE, STATE, asPrinted, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => `${result.out}${result.err || ''}`;
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const short = (commit) => commit.slice(0, 7);
const SAYS = /^this run read /m;

/** An intent worktree whose integrate runs `check`, with a-one built. */
function host(check) {
  const fixture = repo({ config: CONFIG.replace('echo integrate ran', check), state: STATE });
  const tree = worktree(fixture, INTENT_TREE);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  /** `rel` changed in a commit of its own, under an `Item:` trailer for each of `items`. */
  const commit = (rel, body, ...items) => {
    write(tree, rel, body);
    git(tree, ['add', '--', rel]);
    git(tree, ['commit', '-qm', [`change ${rel}`, ...(items.length > 0 ? ['', ...items.map((id) => `Item: ${id}`)] : [])].join('\n'), '--', rel]);
    return git(tree, ['rev-parse', 'HEAD']);
  };
  /** The checks started as a job and waited for. */
  const checked = (...items) => {
    const started = at('integrate', ...items, '--detach');
    assert.equal(started.code, 0, shown(started));
    return at('integrate', ...items, '--wait', '--minutes', '2');
  };
  return { fixture, tree, at, commit, checked };
}

/** The line a wait opens with: the commit it read, HEAD, and the start call `start`. */
const opens = (read, head, start) => new RegExp(`^(?:ERROR \\[\\w+\\] )?this run read ${short(read)}, and HEAD is ${short(head)} now, with other code, ` +
  `which it says nothing of\\. To check HEAD: ${start}\\n`);

for (const [colour, value, code] of [['green', 4, 0], ['red', 3, 2]]) {
  test(`a wait after a refused start says the ${colour} it returns is of an older commit, and prints the call that checks HEAD`, () => {
    const h = host('grep -q "a = 4" src/a.ts');
    const read = h.commit('src/a.ts', `export const a = ${value};\n`);
    const first = h.checked();
    assert.equal(first.code, code, shown(first));
    assert.doesNotMatch(shown(first), SAYS);
    const head = h.commit('src/a.ts', `export const a = ${value === 4 ? 5 : 4};\n`);
    write(h.tree, 'docs/b.md', 'half of a sibling\'s work\n');
    assert.match(h.at('integrate', '--detach').err, /^ERROR \[DIRTY\] /m);

    const older = h.at('integrate', '--wait');

    assert.equal(older.code, code, 'the exit is that of the run');
    assert.match(older.out, opens(read, head, `run\\.cjs integrate --detach --tree ${quoted(h.tree)}`));
    assert.ok(older.out.endsWith(first.out), shown(older));
    const { behind, ...payload } = JSON.parse(h.at('integrate', '--wait', '--json').out);
    assert.deepEqual(behind, { read, head });
    assert.equal(payload.ok, code === 0);

    // The call as printed checks HEAD, and its wait says nothing of another commit.
    git(h.tree, ['checkout', '--', 'docs/b.md']);
    assert.equal(asPrinted(h.fixture, older.out.split('\n')[0], 'integrate')[0].code, 0);
    const now = h.at('integrate', '--wait', '--minutes', '2');
    assert.equal(now.code, code === 0 ? 2 : 0, shown(now));
    assert.doesNotMatch(shown(now), SAYS);
  });
}

test('a run whose commit left the history or this clone says so, and one of a commit that moved the ledger alone says nothing', () => {
  const h = host('true');
  h.commit('src/a.ts', 'export const a = 4;\n');
  reviewed(run, h.fixture, h.tree, ['a-one']);
  const landed = h.checked('--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, /^completed a-one at /m);
  assert.doesNotMatch(landed.out, SAYS, 'its own landing committed the ledger');
  h.commit('.specs-inferno/intents/alpha/notes.md', 'a note\n');
  assert.doesNotMatch(h.at('integrate', '--item', 'a-one', '--wait').out, SAYS);

  const read = git(h.tree, ['rev-parse', 'HEAD']);
  assert.equal(h.checked('--since', 'HEAD~1').code, 0);
  git(h.tree, ['reset', '-q', '--hard', 'HEAD~1']);
  const head = h.commit('src/a.ts', 'export const a = 6;\n');
  const other = h.at('integrate', '--wait');
  assert.equal(other.code, 0, shown(other));
  assert.match(other.out, opens(read, head, `run\\.cjs integrate --since [0-9a-f]{40} --detach --tree ${quoted(h.tree)}`), 'the start keeps the flags of the run');
});

test('the wait of a run that landed its items says nothing of what others commit after it, and says it once an item of the landing is changed again', () => {
  const h = host('true');
  h.commit('src/a.ts', 'export const a = 4;\n', 'a-one');
  reviewed(run, h.fixture, h.tree, ['a-one']);
  const read = git(h.tree, ['rev-parse', 'HEAD']);
  const landed = h.checked('--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  const wait = () => h.at('integrate', '--item', 'a-one', '--wait');

  // The next item, in a file of its own and in one the landed item owns too.
  h.commit('docs/b.md', 'the next item\n', 'a-two');
  assert.equal(wait().out, landed.out);
  h.commit('src/a.ts', 'export const a = 5;\n', 'a-two');
  assert.equal(wait().out, landed.out);
  assert.equal(JSON.parse(h.at('integrate', '--item', 'a-one', '--wait', '--json').out).behind, undefined);

  // A correction of the landed item is code its green says nothing of.
  const head = h.commit('src/a.ts', 'export const a = 6;\n', 'a-one');
  const older = wait();
  assert.equal(older.code, 0, shown(older));
  assert.match(older.out, opens(read, head, `run\\.cjs integrate --item a-one --detach --tree ${quoted(h.tree)}`));
});

test('a named run that was red or refused landed nothing, so a commit of the next item after it is told', () => {
  const h = host('grep -q "a = 9" src/a.ts');
  h.commit('src/a.ts', 'export const a = 4;\n', 'a-one');
  reviewed(run, h.fixture, h.tree, ['a-one']);
  const read = git(h.tree, ['rev-parse', 'HEAD']);
  const started = JSON.parse(h.at('integrate', '--item', 'a-one', '--detach', '--json').out);
  const red = h.at('integrate', '--item', 'a-one', '--wait', '--minutes', '2');
  assert.equal(red.code, 2, shown(red));
  assert.doesNotMatch(red.out, SAYS);
  const head = h.commit('docs/b.md', 'the next item\n', 'a-two');
  const start = `run\\.cjs integrate --item a-one --detach --tree ${quoted(h.tree)}`;
  assert.match(h.at('integrate', '--item', 'a-one', '--wait').out, opens(read, head, start));
  writeFile(started.result, JSON.stringify({ refused: { code: 'TREE_BUSY', message: 'a record runs in this tree', exit: 2 } }));
  const refused = h.at('integrate', '--item', 'a-one', '--wait');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, opens(read, head, start));
});

test('a run that names no item counts on while each commit after it is of items no commit it read names, and says so for any other', () => {
  for (const [check, code] of [['true', 0], ['false', 2]]) {
    const h = host(check);
    h.commit('docs/a.md', 'the item before\n', 'a-two');
    const read = h.commit('src/a.ts', 'export const a = 4;\n', 'a-one');
    const first = h.checked();
    assert.equal(first.code, code, shown(first));
    const wait = () => h.at('integrate', '--wait');
    const start = `run\\.cjs integrate --detach --tree ${quoted(h.tree)}`;

    // The next items, the second commit of one too, in a file the run judged as well, and the ledger beside them.
    h.commit('docs/b.md', 'the next item\n', 'a-three');
    h.commit('src/a.ts', 'export const a = 5;\n', 'a-three', 'a-four');
    const beside = h.commit('.specs-inferno/intents/alpha/notes.md', 'a note\n');
    assert.equal(wait().out, first.out);
    assert.equal(JSON.parse(h.at('integrate', '--wait', '--json').out).behind, undefined);

    const told = (what, make) => {
      const head = make();
      const older = wait();
      assert.equal(older.code, code, shown(older));
      assert.match(older.out, opens(read, head, start), what);
      git(h.tree, ['reset', '-q', '--hard', beside]);
    };
    told('a correction of an item the run judged', () => h.commit('src/a.ts', 'export const a = 6;\n', 'a-one'));
    told('one that names it beside a new item', () => h.commit('src/a.ts', 'export const a = 6;\n', 'a-three', 'a-one'));
    told('one of an item whose only commit came before the last one it read', () => h.commit('docs/a.md', 'again\n', 'a-two'));
    told('a commit that names no item', () => h.commit('docs/b.md', 'whose\n'));
    told('a merge, though every commit it brings names a new item', () => {
      git(h.tree, ['checkout', '-q', '-b', 'peer']);
      h.commit('docs/c.md', 'a peer\n', 'a-five');
      git(h.tree, ['checkout', '-q', `inferno-intent/${INTENT_TREE}`]);
      git(h.tree, ['merge', '-q', '--no-ff', '--no-edit', 'peer']);
      git(h.tree, ['branch', '-q', '-D', 'peer']);
      return git(h.tree, ['rev-parse', 'HEAD']);
    });
    told('the commit it read made anew', () => {
      git(h.tree, ['reset', '-q', '--hard', read]);
      write(h.tree, 'src/a.ts', 'export const a = 7;\n');
      git(h.tree, ['commit', '-q', '--amend', '-am', 'made anew\n\nItem: a-three']);
      return git(h.tree, ['rev-parse', 'HEAD']);
    });
  }
});

test('a refused run and one of a commit this clone lacks open the same way, and the start leaves out the cause of the old red', () => {
  const h = host('true');
  const read = h.commit('src/a.ts', 'export const a = 4;\n');
  const started = JSON.parse(h.at('integrate', '--detach', '--json').out);
  assert.equal(h.at('integrate', '--wait', '--minutes', '2').code, 0);
  const head = h.commit('src/a.ts', 'export const a = 5;\n');
  const job = started.result.replace(/\.result\.json$/, '.json');
  const now = JSON.parse(fs.readFileSync(job, 'utf8'));
  const start = `run\\.cjs integrate --detach --tree ${quoted(h.tree)}`;

  writeFile(started.result, JSON.stringify({ refused: { code: 'TREE_BUSY', message: 'a record runs in this tree', exit: 2 } }));
  const refused = h.at('integrate', '--wait');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, opens(read, head, start));
  assert.match(refused.err, /^ERROR \[TREE_BUSY\] .*\na record runs in this tree$/m);

  writeFile(started.result, JSON.stringify({ exit: 0, payload: { ok: true }, out: ['green'] }));
  writeFile(job, JSON.stringify({ ...now, head: 'd'.repeat(40), own: [['--cause', 'a slow host'], ['--by', 'rev-1']] }));
  const lost = h.at('integrate', '--wait');
  assert.equal(lost.code, 0, shown(lost));
  assert.match(lost.out, opens('d'.repeat(40), head, start));

  // A job file written before the runner kept the commit tells nothing.
  writeFile(job, JSON.stringify({ ...now, head: undefined }));
  assert.equal(h.at('integrate', '--wait').out, 'green\n');
});

test('verify-item --wait says it when a file of its item moved since, and not over a sibling\'s commit or its own work committed', (t) => {
  const f = attribution.fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const wait = () => f.human('verify-item', 'a', '--wait', '--minutes', '2', '--tree', f.root);
  const dispatch = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(dispatch, ['a.cjs']);
  const read = f.git('rev-parse', 'HEAD');
  assert.equal(f.call('verify-item', 'a', '--detach', '--tree', f.root).code, 0);
  const first = wait();
  assert.equal(first.code, 0, first.out);
  assert.doesNotMatch(first.out, SAYS);
  // The item's work is committed as it was checked, and a sibling commits its own.
  f.land('a.cjs');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.land('b.cjs');
  assert.equal(wait().out, first.out);

  f.write('a.cjs', 'module.exports = 3;\n');
  f.land('a.cjs');
  const older = wait();
  assert.equal(older.code, 0, older.out);
  assert.match(older.out, opens(read, f.git('rev-parse', 'HEAD'), `run\\.cjs verify-item a --detach --tree ${quoted(f.root)}`));
});

test('verify-item --wait says it too when a sibling\'s commit changed a file of its item, since it lands nothing', (t) => {
  const f = attribution.fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const wait = () => f.human('verify-item', 'a', '--wait', '--minutes', '2', '--tree', f.root);
  const dispatch = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(dispatch, ['a.cjs']);
  f.land('a.cjs');
  const read = f.git('rev-parse', 'HEAD');
  assert.equal(f.call('verify-item', 'a', '--detach', '--tree', f.root).code, 0);
  const first = wait();
  assert.equal(first.code, 0, first.out);
  assert.doesNotMatch(first.out, SAYS);

  f.write('a.cjs', 'module.exports = 4;\n');
  f.git('commit', '-qam', 'a peer\n\nItem: b');
  assert.match(wait().out, opens(read, f.git('rev-parse', 'HEAD'), `run\\.cjs verify-item a --detach --tree ${quoted(f.root)}`));
});
