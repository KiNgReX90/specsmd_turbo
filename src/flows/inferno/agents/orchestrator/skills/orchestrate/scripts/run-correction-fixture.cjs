'use strict';

/**
 * Test fixtures for a correction that takes its rule files and its sweep from a command: the intent tree of
 * run-review-decided-fixture.cjs on a host with rule files, its item built by a dispatch, and the steps of a round.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const decided = require('./run-review-decided-fixture.cjs');
const lib = require('./run-lib.cjs');
const { decisionOwed } = require('./run-review-decided.cjs');
const { QUALITY_CONFIG, STANDARDS } = require('./run-review-quality-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');

const { NEW, SPEC, commit, parcel } = decided;
const OLD = NEW.replace('0.1.86', '0.1.85');

/** The spec of a-one names `pattern` as its sweep from the next commit on, or none for null. */
function sweeps(tree, pattern) {
  const text = fs.readFileSync(path.join(tree, SPEC), 'utf8').replace(/^sweep: .*\n/m, '');
  write(tree, SPEC, pattern === null ? text : text.replace('status: pending\n', `status: pending\nsweep: ${pattern}\n`));
  return commit(tree, `a-one sweeps ${pattern}`);
}

/**
 * The host: `files` beside its rule files, and `correct`, one round of the warm builder: its dispatch, its edits, null for a file it takes away, its
 * accept and its commit. Before it `decide` does what a finding that came back asks for: the oracle, and its decision in the spec, here a row more of
 * Edge Cases, in a commit of its own.
 */
function shop({ files = {}, config = QUALITY_CONFIG, ...options } = {}) {
  const h = parcel({ ...options, config, files: { ...STANDARDS, ...files } });
  const passed = (result) => {
    assert.equal(result.code, 0, result.all);
    return result;
  };
  const accept = (id, paths, ...extra) => h.at(['accept-dispatch', id, '--changed-paths', JSON.stringify(paths), ...extra]);
  let asks = 0;
  const decide = () => {
    if (!decisionOwed(h.tree, 'alpha', lib.readLedger(h.tree).intents[0].items[0])) return;
    passed(h.ask(...(asks > 0 ? ['--new', 'it came back once more'] : [])));
    asks += 1;
    write(h.tree, SPEC, fs.readFileSync(path.join(h.tree, SPEC), 'utf8').replace('| --- | --- | --- |\n', `$&| Decision ${asks} | It holds | \`src/a.test.ts\` :: decision ${asks} |\n`));
    commit(h.tree, 'the decision stands in the item');
  };
  const correct = (changes, { send = [], accept: extra = [] } = {}) => {
    decide();
    const sent = passed(h.send(...send));
    const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
    for (const [file, body] of Object.entries(changes)) {
      if (body === null) fs.rmSync(path.join(h.tree, file));
      else write(h.tree, file, body);
    }
    passed(accept(id, Object.keys(changes), ...extra));
    commit(h.tree, 'the correction of a-one\n\nItem: a-one');
    return { ...sent, id };
  };
  return { ...h, accept, correct, decide, passed, review: (...extra) => h.at(['review', '--item', 'a-one', ...extra]), head: () => git(h.tree, ['rev-parse', 'HEAD']) };
}

/** The flag of an accept, by the file: `[how many lines, why]`, and `test` as it is. */
const stays = (named) => ['--stays', JSON.stringify(Object.fromEntries(Object.entries(named).map(([key, entry]) => [key, Array.isArray(entry) ? { lines: entry[0], why: entry[1] } : entry])))];
const rules = (sent) => sent.out.split('\n').filter((line) => line.startsWith('standards ')).map((line) => path.basename(line));
/** The lines of a text that start with `word`, its indent aside. */
const linesOf = (sent, word) => sent.out.split('\n').map((line) => line.trim()).filter((line) => line.startsWith(`${word} `));

const CLAIM = { 'docs/b.md': 'docs\nA fault that is being exploited is reported.\n', 'src/b.ts': 'export const b = "actively exploited in it";\n' };
const DONE = { 'docs/b.md': 'docs\nA fault is reported.\n', 'src/b.ts': 'export const b = "reported";\n' };
/** The item owns every file that holds the claim. */
const OWNS = { files: CLAIM, editable: ['src/a.ts', 'src/a2.test.ts', 'src/list.test.ts', 'src/b.ts', 'docs/b.md'] };
/** What an accept is printed with for a file that keeps lines. */
const A_FILE = '"<file>":{"lines":<count>,"why":"<why they stay>"}';
const owed = (result, text) => {
  assert.equal(result.code, 3, result.all);
  assert.match(result.out, /^sweep owed for a-one: /, result.all);
  assert.doesNotMatch(result.out, /^dispatch /m, 'no reader goes out');
  if (text) assert.ok(result.out.includes(text), result.out);
};
const goesOut = (result) => {
  assert.equal(result.code, 3, result.all);
  assert.match(result.out, /^dispatch specsmd-inferno-reviewer /m, result.all);
  return result;
};

module.exports = { ...decided, A_FILE, CLAIM, DONE, OLD, OWNS, goesOut, linesOf, owed, rules, shop, stays, sweeps };
