'use strict';

// A repository of its own that holds a made tree, for what an answer for a test put back is held against (run-test-size-fixture.cjs and
// run-test-kit-fixture.cjs): what the base has, what it brings later, what an item finds at its start and what each of its commits leaves,
// each a path to its rows, or to null where a file goes. What the item leaves at the end is told by `edit`, a change of a few of those rows.

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const went = require('./run-test-went.cjs');

/** What `weigh` of run-test-went.cjs gave in the last call: how much it read is in its `load`. */
const loads = [];
const { wentOver } = went;
// Before run-test-put-back.cjs takes it: what an answer was held against is told by nothing it prints.
went.wentOver = (...given) => {
  const over = wentOver(...given);
  const { weigh } = over;
  over.weigh = (ask) => { loads.push(weigh(ask)); return loads.at(-1); };
  return over;
};
const { answersOver } = require('./run-test-answer.cjs');
const { testsChanged } = require('./run-test-changes.cjs');
const { tempDir } = require('./test-temp.cjs');

const DIFF = ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
const OURS = 'the-answering-cases-are-sent';

/** The tree of the states given, whose item puts the test `title` of the file `first` back, with a fold of what came `later` before the commit `foldAt`. */
function madeOf({ base, later, start, commits, foldAt, first, title }) {
  const root = tempDir('inferno-made-');
  const git = (args, input) => execFileSync('git', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 2 ** 29, stdio: ['pipe', 'pipe', 'pipe'] });
  git(['init', '-q', '-b', 'main']);
  let marks = 0;
  /** One commit for git to take in: `files` on top of the commit `from`, and `merged` with another where that is given. */
  const told = (branch, files, { from = null, merged = null, trailer = '' } = {}) => {
    marks += 1;
    const data = (text) => `data ${Buffer.byteLength(text)}\n${text}\n`;
    return { mark: `:${marks}`, text: [`commit refs/heads/${branch}\nmark :${marks}\ncommitter Fixture <fixture@example.test> ${1700000000 + marks} +0000\n${data(`the shop moved${trailer && `\n\n${trailer}\n`}`)}`,
      from ? `from ${from}\n` : '', merged ? `merge ${merged}\n` : '', ...Object.entries(files).map(([file, rows]) => (rows === null ? `D ${file}\n` : `M 100644 inline ${file}\n${data(`${rows.join('\n')}\n`)}`))].join('') };
  };
  /** The commits `some`, each as `told` gives it, taken in by one call: their hashes. */
  const taken = (some) => {
    const file = path.join(root, '.git', 'made');
    git(['fast-import', '--quiet', '--force', `--export-marks=${file}`], some.map(({ text }) => text).join(''));
    const by = new Map(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => line.split(' ')));
    return some.map(({ mark }) => by.get(mark));
  };
  const main = told('main', base);
  const tip = told('later', later, { from: main.mark });
  const all = [main, tip, told('item', start, { from: main.mark, trailer: 'Item: another-one' })];
  commits.forEach((files, at) => {
    if (at === foldAt) all.push(told('item', later, { from: all.at(-1).mark, merged: tip.mark }));
    all.push(told('item', files, { from: all.at(-1).mark, trailer: `Item: ${OURS}` }));
  });
  const [held, brought, from, ...since] = taken(all);
  const last = since.at(-1);

  /**
   * What verify-item reads of the item where it leaves its tree with the rows that `edit` gives for some files, a path to its rows, by those it has: the lines switched `off`
   * and those `guarded`, why an answer for the test put back was `refused` and the `load` of it. `since` are edits that the item commits first. No answer is given where `silent` is set.
   */
  const answered = (edit = () => ({}), { since: before = [], silent = false } = {}) => {
    loads.length = 0;
    const now = new Map();
    const rowsOf = (file) => now.get(file) ?? git(['cat-file', 'blob', `${last}:${file}`]).split('\n').slice(0, -1);
    let head = last;
    const states = [...before, edit].map((change) => {
      const files = change(rowsOf);
      for (const [file, rows] of Object.entries(files)) now.set(file, rows ?? []);
      [head] = taken([told('try', files, { from: head, trailer: `Item: ${OURS}` })]);
      return head;
    });
    git(['update-ref', '--no-deref', 'HEAD', states.at(-2) ?? last]);
    git(['read-tree', states.at(-1)]);
    const files = [...new Set([from, brought].flatMap((state) => git(['diff', '--cached', '--name-only', '-z', '--no-renames', state]).split('\0').filter(Boolean)))];
    const answers = silent ? null : answersOver({ put_backs: [`${first}: ${title}`], becauses: ['each was held against what stands now'] }, []);
    const { switched_off: off, guarded } = testsChanged(git, DIFF, from, files, [{ held, tip: brought }], [brought], [OURS], answers);
    return { off, guarded, refused: answers?.refused(), files, load: loads.at(-1)?.load, first, lineOf: (file, row) => rowsOf(file).findLastIndex((each) => each.includes(row)) + 1 };
  };
  return {
    answered,
    files: () => git(['ls-tree', '-r', '--name-only', '-z', last]).split('\0').filter(Boolean),
    /** How often the files under `dir` in the item's last commit say what `sign` tells. */
    count: (sign, dir) => (git(['archive', last, dir]).match(sign) || []).length,
  };
}

/** The `rows` of a file with the one that says `said` changed for what `by` makes of it, a list of rows. Only one does. */
function changed(rows, said, by) {
  const at = rows.findIndex((row) => row.includes(said));
  if (at < 0 || rows.findLastIndex((row) => row.includes(said)) !== at) throw new Error(`not one row says ${said}`);
  return rows.toSpliced(at, 1, ...by(rows[at]));
}

/** Holds that the line of the test put back stays off with an answer given, and that this is refused where `row` stands in `file` now, the last one that says it, or where it is a list one of these. */
function holds(read, row, file = read.first) {
  assert.deepStrictEqual([read.off.length, read.guarded], [1, []]);
  assert.match(read.off[0].unanswered ?? '', new RegExp(` at ${file.replaceAll('.', '\\.')}:(?:${[row].flat().map((said) => read.lineOf(file, said)).join('|')})(?!\\d)`));
}

module.exports = { changed, holds, madeOf };
