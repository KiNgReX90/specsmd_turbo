'use strict';

/**
 * Where and how a host's mutant tests run, under `mutate` beside `sealed` and `session`.
 *
 * `mutate.run` is the wrapper every mutant test runs through: one command that holds `{tree}` and
 * `{test}` once each after the wrapper's own words, such as `bash tools/remote-test.sh auto {tree}
 * {test}`. A reviewer writes the bare test and the host decides the machine. Each part goes in as
 * one single-quoted shell word, as a session command gets INFERNO_TREE and INFERNO_TEST, so the
 * wrapper gets the whole test as one argument and runs it under bash. A test that already starts
 * with the wrapper's own words runs as written, never wrapped twice. A host whose recorded reviews
 * spell the wrapper in other ways (behind an environment prefix, by its path under `~`, in quotes)
 * sets `mutate.wrapped`, a regex of those spellings: a test it matches at its start, as the
 * reviewer wrote it, also runs as written. A regex an empty test matches would mark every test, so
 * it is refused, and so is the key without `mutate.run`. `mutate.session.match` is not read for
 * this: it may match the wrapped command loosely enough to reach a bare test too.
 * `mutate.session` matches on the command as wrapped, as it does on a hand-written one, and a
 * session of a wrapped test runs the bare test. A Rust switch is exported before the wrapper, as
 * for a hand-written one, so the wrapper passes INFERNO_MUTANT on to the test. A test the wrapper
 * carries takes no seat on this machine's build wrapper (run-lib.cjs runShell): the wrapper queues
 * it on the machine it runs on, and a seat here for the call that carries it there made the test
 * wait behind its own caller where both are one machine.
 *
 * `mutate.checks` names the host's checks. A contract check or a lint prints no test runner's
 * summary, so its red run reads no verdict. Each entry is `{match, finding}`: `match`, a regex
 * that marks a test command as that check where it matches the command as the reviewer wrote it,
 * and `finding`, a regex of the line the check prints on a finding. A red run of a check that
 * printed that line reads caught (run-mutate-verdict.cjs). A wrapper that refused prints no such
 * line, so it still reads no verdict. An entry `{match, exit: true}` names a check, or a diagnosis
 * probe, whose exit is its verdict and that goes through the wrapper all the same (run-check-exit.cjs).
 *
 * `mutate.no_tests` lists regexes of what a runner prints when its command selected no test and it exits
 * 0 all the same. A run whose log one of them matches reads no verdict (run-mutate-verdict.cjs), beside
 * the runners read there without the key.
 *
 * `verification.run` and `verification.wrapped` place an item's own check the same way for
 * verify-item (run-item-check.cjs). Both pairs are read and refused by `validateWrapper` and
 * `wrapperOf`, so they cannot drift apart. A leaf: it loads no script that loads the config reader.
 */

const { RunError } = require('./run-error.cjs');

const PART = /\{(tree|test)\}/g;
const CHECK_SHAPE = 'a map of match and finding, or of match and exit: true';
const RUN_SHAPE = 'the wrapper\'s command with {tree} and {test} once each, after its own words';

/** One single-quoted shell word holding `value`, as a session command's variables are exported. */
const quote = (value) => `'${String(value).replace(/'/g, "'\\''")}'`;

const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

function regexOf(bad, key, source) {
  if (!nonEmpty(source)) throw bad(key, 'a non-empty regex');
  try {
    return new RegExp(source, 'm');
  } catch (error) {
    throw bad(key, `a regex (${error.message})`);
  }
}

const badIn = (file) => (key, what) => new RunError(`${key} in ${file} must be ${what}.`, 'BAD_CONFIG');

/** Refuse a `<section>.run` or `<section>.wrapped` of `block` this runner cannot use, naming the file. */
function validateWrapper(block, section, file) {
  const bad = badIn(file);
  if (block.run !== undefined) {
    const text = block.run;
    const count = (part) => (typeof text === 'string' ? text.split(`{${part}}`).length - 1 : 0);
    if (!nonEmpty(text) || count('tree') !== 1 || count('test') !== 1 || text.slice(0, text.search(PART)).trim() === '') {
      throw bad(`${section}.run`, RUN_SHAPE);
    }
  }
  if (block.wrapped !== undefined) {
    if (regexOf(bad, `${section}.wrapped`, block.wrapped).test('')) {
      throw bad(`${section}.wrapped`, 'a regex that an empty test does not match, or every test reads as wrapped');
    }
    if (block.run === undefined) throw bad(`${section}.wrapped`, `set beside ${section}.run, the wrapper whose spellings it marks`);
  }
}

/** Refuse a `mutate.run`, `mutate.wrapped`, `mutate.no_tests` or `mutate.checks` this runner cannot use, naming the file. */
function validateHost(mutate, file) {
  const bad = badIn(file);
  validateWrapper(mutate, 'mutate', file);
  if (mutate.no_tests !== undefined) {
    if (!Array.isArray(mutate.no_tests) || mutate.no_tests.length === 0) throw bad('mutate.no_tests', 'a list of regexes');
    mutate.no_tests.forEach((source, i) => {
      if (regexOf(bad, `mutate.no_tests[${i}]`, source).test('')) {
        throw bad(`mutate.no_tests[${i}]`, 'a regex that an empty log does not match, or every green run reads as one that selected no test');
      }
    });
  }
  if (mutate.checks === undefined) return;
  if (!Array.isArray(mutate.checks)) throw bad('mutate.checks', 'a list of {match, finding} or {match, exit: true}');
  mutate.checks.forEach((entry, i) => {
    const at = `mutate.checks[${i}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw bad(at, CHECK_SHAPE);
    const extra = Object.keys(entry).filter((key) => !['match', 'finding', 'exit'].includes(key));
    if (extra.length > 0) throw bad(at, `${CHECK_SHAPE}, not ${extra.join(', ')}`);
    regexOf(bad, `${at}.match`, entry.match);
    if (entry.exit === undefined) {
      regexOf(bad, `${at}.finding`, entry.finding);
      return;
    }
    if (![true, 'true'].includes(entry.exit)) throw bad(`${at}.exit`, 'true, or left out');
    if (entry.finding !== undefined) throw bad(at, `${CHECK_SHAPE}, never of both: one check has one verdict`);
    if (mutate.run === undefined) throw bad(`${at}.exit`, 'set beside mutate.run, the wrapper the check goes through');
  });
}

/**
 * The wrapper a block (`mutate` or `verification`) names, or null without one: its command, its
 * own words, and `wrapped`, the regex of the other spellings of an already wrapped test, null
 * without it.
 */
function wrapperOf(block) {
  const run = block && block.run;
  return run ? {
    text: run,
    words: run.slice(0, run.search(PART)).trim(),
    wrapped: block.wrapped ? new RegExp(block.wrapped) : null,
  } : null;
}

/**
 * The host's wrapper and checks a config names: `run` as `wrapperOf` reads `mutate`; `checks` empty
 * without any, each with its `finding` line, or `exit` true and a `finding` of null.
 */
function hostOf(config) {
  const mutate = (config && config.mutate) || {};
  const checks = (mutate.checks || []).map((entry) => ({
    match: new RegExp(entry.match, 'm'), finding: entry.finding === undefined ? null : new RegExp(entry.finding, 'm'), exit: entry.exit !== undefined,
  }));
  return { run: wrapperOf(mutate), checks };
}

/** Where `text` goes on behind the wrapper's own words, or behind a spelling `mutate.wrapped` marks; -1 when it starts with neither. */
function wrapperEnd(run, text) {
  if (text.startsWith(run.words) && (text.length === run.words.length || /\s/.test(text[run.words.length]))) return run.words.length;
  const marked = run.wrapped && run.wrapped.exec(text);
  return marked && marked.index === 0 ? marked[0].length : -1;
}

/** Whether `test` already starts with the wrapper's own words, or with a spelling `mutate.wrapped` marks. */
const startsWrapped = (run, test) => wrapperEnd(run, test.trimStart()) >= 0;

/** The first shell word of a command, quotes and all, with no operator in it. */
const FIRST_WORD = /^(?:'[^']*'|"(?:\\.|[^"\\])*"|[^\s'";&|])+\s*/;

/**
 * The commands `test` may run: itself, or behind the host's wrapper what it hands the wrapper. As many
 * words may stand before that as the template holds before `{test}`, and since a spelling
 * `mutate.wrapped` marks may end inside those, each place the command can start gives one.
 */
function handed(run, test) {
  const text = test.trim();
  const end = run ? wrapperEnd(run, text) : -1;
  if (end < 0) return [text];
  const from = end === run.words.length ? end : 0;
  const most = run.text.slice(from, run.text.indexOf('{test}')).split(/\s+/).filter(Boolean).length;
  const found = [];
  let rest = text.slice(end).trim();
  for (let i = 0; i <= most; i += 1) {
    const quoted = /^(?:'([^']*)'|"([^"\\]*)")$/.exec(rest);
    found.push(quoted ? quoted[1] || quoted[2] || '' : rest);
    const word = FIRST_WORD.exec(rest);
    if (!word) break;
    rest = rest.slice(word[0].length);
  }
  return found;
}

/** The command `test` runs as on `tree`: through the host's wrapper, or as written. */
function commandOf(host, tree, test) {
  if (!host.run || startsWrapped(host.run, test)) return test;
  return host.run.text.replace(PART, (all, part) => quote(part === 'tree' ? tree : test));
}

module.exports = { commandOf, handed, hostOf, quote, startsWrapped, validateHost, validateWrapper, wrapperOf };
