'use strict';

/**
 * What a test file is, which added line switches a test off, and which lines a diff adds:
 * the rules verify-item reads for an item's `tests_changed` (run-item-proof.cjs). Ported from
 * the Turbo flow's rules, plus the Rust and node runners the INFERNO scripts run.
 *
 * A test file is known by its path only:
 *
 *   JS/TS    *.test.*, *.spec.*, anything under a __tests__/ folder, and node's
 *            *-test.{js,cjs,mjs} and *_test.{js,cjs,mjs}
 *   Java     *Test.java, *Tests.java, *IT.java, anything under src/test/
 *   Python   test_*.py, *_test.py, anything under a tests/ or test/ folder
 *   Go       *_test.go
 *   Rust     tests.rs, *_test.rs, *_tests.rs, anything under a tests/ folder
 *
 * A switch-off marker is `.skip(`, `.fixme(`, `.only(` or `.todo(` on it, test, describe, context
 * or suite, also as a conditional callee (`(cond ? test : test.skip)(`), and vitest's skipIf( and
 * runIf(; it.fails( and test.fails( (vitest); xit(, xdescribe(, xtest(, fit(, fdescribe(;
 * @Disabled, @Ignore; @pytest.mark.skip (and skipif), @pytest.mark.xfail, @unittest.skip,
 * pytest.skip(, pytest.xfail(; Go's t.Skip( (also t.Skipf( and t.SkipNow(); node --test's
 * `skip`, `todo` or `only` option set to anything but false, and its t.skip( and t.todo(;
 * and cargo's #[ignore] attribute, also under cfg_attr. The list is fixed here, not configured
 * per host.
 *
 * A marker whose skip is computed is a guard (`isGuard`): it runs the test on a machine that has what
 * the test needs, so on a test nobody held before it mutes nothing. Every other marker mutes. What a
 * guard means for a test the base held is read in run-test-changes.cjs.
 *
 * What a string or a template literal holds is no marker: a test of a test reader plants such strings.
 * A line whose quotes do not balance is read as it stands.
 *
 * A marker is read only in the test files of the languages whose runner knows it, picked by
 * the file's extension: a helper named fit( in a Rust test is no switch-off. A file of an
 * extension none of these is read against every marker, and so is a line read with no file.
 * A bare fit( call in a JS or TS test file stays one: lines are read, not syntax.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const SWITCH_OFF_BY_LANGUAGE = {
  js: [
    /\b(?:it|test|describe|context|suite)\.(?:skip|only|todo|fixme)(?:\.each)?\s*\(/,
    // vitest's computed skip, and the marker as a conditional callee: (cond ? test : test.skip)('x', ...), either way round.
    /\b(?:it|test|describe|context|suite)(?:\.\w+)*\.(?:skipIf|runIf)\s*\(/,
    /\b(?:it|test|describe|context|suite)(?:\.\w+)*\.(?:skip|fixme)\s*\)\s*(?:\.each\s*)?\(/,
    /\?\s*(?:it|test|describe|context|suite)(?:\.\w+)*\.(?:skip|fixme)\s*:[^)]*\)\s*(?:\.each\s*)?\(/,
    /\b(?:it|test)\.fails(?:\.each)?\s*\(/,
    /(?<![\w$.])(?:xit|xdescribe|xtest|fit|fdescribe)\s*\(/,
    // node --test: test('x', { skip: true }, ...) and the test context's t.skip() and t.todo().
    /\b(?:it|test|describe|suite)\s*\(\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`|[\w$.]+)\s*,\s*\{[^}]*?\b(?:skip|todo|only)\s*:\s*(?!(?:false|0|null|undefined)\s*[,}])[^\s,}]/,
    /(?<![\w$.])t\.(?:skip|todo|fixme)\s*\(/,
  ],
  jvm: [/@(?:Disabled|Ignore)\b/],
  python: [/@pytest\.mark\.(?:skip|xfail)/, /@unittest\.skip/, /\bpytest\.(?:skip|xfail)\s*\(/],
  go: [/\bt\.Skip(?:f|Now)?\s*\(/],
  // cargo test: #[ignore], #[ignore = "why"], #[cfg_attr(windows, ignore)].
  rust: [/^\s*#\[\s*(?:ignore\b|cfg_attr\s*\(.*\bignore\b)/],
};

/** Every marker, the list a file of an unknown extension is read against. */
const SWITCH_OFF = Object.values(SWITCH_OFF_BY_LANGUAGE).flat();

const LANGUAGE_BY_EXTENSION = {
  js: 'js', cjs: 'js', mjs: 'js', jsx: 'js', ts: 'js', cts: 'js', mts: 'js', tsx: 'js',
  java: 'jvm', kt: 'jvm', kts: 'jvm',
  py: 'python',
  go: 'go',
  rs: 'rust',
};

/** A path with forward slashes and no leading `./` or trailing `/`. */
const normPath = (file) => String(file || '').trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/\/+$/, '');

/** True when the repo-relative path is a test file, by its name or folder. */
function isTestFile(relPath) {
  const parts = normPath(relPath).split('/');
  const name = parts[parts.length - 1];
  const folders = parts.slice(0, -1);
  if (/\.(?:test|spec)\./.test(name)) return true;
  if (/[-_]test\.[cm]?js$/.test(name)) return true;
  if (/(?:Test|Tests|IT)\.java$/.test(name)) return true;
  if (/^test_.*\.py$/.test(name) || /_test\.py$/.test(name)) return true;
  if (/_test\.go$/.test(name)) return true;
  if (name === 'tests.rs' || /_tests?\.rs$/.test(name)) return true;
  return folders.some((folder) => folder === '__tests__' || folder === 'tests' || folder === 'test');
}

/** The markers a test file is read against: its language's by extension, else every marker. */
function switchOffMarkers(file) {
  const name = normPath(file).split('/').pop();
  const dot = name.lastIndexOf('.');
  const language = dot > 0 ? LANGUAGE_BY_EXTENSION[name.slice(dot + 1).toLowerCase()] : undefined;
  return language ? SWITCH_OFF_BY_LANGUAGE[language] : SWITCH_OFF;
}

/** Whether the file is JS or TS by its extension, and so read as code: a list of data or a page among the tests is not. */
const isScript = (file) => switchOffMarkers(file) === SWITCH_OFF_BY_LANGUAGE.js;

/** Whether the file may hold a test that is read as code: a script, or a page of one with its markup. */
const holdsTests = (file) => isScript(file) || /\.(?:svelte|vue|astro)$/i.test(file);

const LITERAL_AT = /(['"`])(?:[^\\]|\\.)*?\1/y;
const REGEX_AT = /\/(?![/*])(?:\[(?:[^\]\\]|\\.)*\]|[^/\\[]|\\.)+\//y;

/**
 * The line with all its string, template and regex literals hold as spaces, their quotes kept, or null
 * when a quote on it closes nowhere. A slash opens a regex only where no value stands before it to divide.
 */
function blanked(line) {
  let out = '';
  while (out.length < line.length) {
    const at = out.length;
    const literal = '\'"`'.includes(line[at]) ? LITERAL_AT : line[at] === '/' && /(?:^|[(,=:[!&|?{};]|=>|\breturn)\s*$/.test(out) ? REGEX_AT : null;
    if (literal) literal.lastIndex = at;
    const held = literal && literal.exec(line);
    if (literal === LITERAL_AT && !held) return null;
    out += held ? `${line[at]}${' '.repeat(held[0].length - 2)}${line[at]}` : line[at];
  }
  return out;
}

/** Whether `text`, a blanked line of the test file `file`, holds a marker. */
const marked = (text, file) => switchOffMarkers(file).some((pattern) => pattern.test(text));

/** True when the line, added to the test file `file`, switches a test off, a guard included. */
function isSwitchOff(line, file) {
  const text = blanked(String(line));
  return marked(text === null ? String(line) : text, file);
}

/** The bracket at `open` of a blanked text: `parts`, what its own commas set apart, blank ones left out, and `end`, its closing one, or null when the text ends first. */
function bracket(text, open) {
  const cuts = [open];
  let depth = 0;
  let end = null;
  for (let at = open; at < text.length && end === null; at += 1) {
    if ('([{'.includes(text[at])) depth += 1;
    else if (')]}'.includes(text[at])) depth -= 1;
    if (depth === 0) end = at;
    else if (depth === 1 && text[at] === ',') cuts.push(at);
  }
  const stops = [...cuts.slice(1), end === null ? text.length : end];
  return { parts: cuts.map((cut, index) => [cut + 1, stops[index]]).filter((part) => text.slice(...part).trim() !== ''), end };
}

/** Where the bracket closing at `close` opens in a blanked text, or -1. */
function opening(text, close) {
  let depth = 0;
  for (let at = close; at >= 0; at -= 1) {
    if (')]}'.includes(text[at])) depth += 1;
    else if ('([{'.includes(text[at])) depth -= 1;
    if (depth === 0) return at;
  }
  return -1;
}

const LITERAL = /^(?:true|false|null|undefined|-?\d[\d._]*|(['"`])\s*\1)$/;
const OFF = /\.(?:skip|fixme)$/;

/**
 * The computed skips of `text`, a blanked text, each as { cut, value, when, call }: `cut`, what has to go
 * for the marker to be gone, `value`, where its condition stands, `when`, whether the test is skipped or
 * run where that holds, and `call`, where the brackets open that hold the title and the body of the
 * test it stands on, -1 when they cannot be read, or null for one in a test's body. A condition that
 * is a literal computes nothing.
 */
function guardsIn(text) {
  const found = [];
  const add = (cut, value, when, call) => {
    if (!LITERAL.test(text.slice(...value).trim()) && !found.some((guard) => guard.cut[0] === cut[0])) found.push({ cut, value, when, call });
  };
  // test('x', { skip: <expression> }, ...)
  for (const match of text.matchAll(/\b(?:it|test|describe|suite)\s*\(\s*(?:'[^']*'|"[^"]*"|`[^`]*`|[\w$.]+)\s*,\s*\{/g)) {
    for (const part of bracket(text, match.index + match[0].length - 1).parts) {
      const key = /^\s*skip\s*:/.exec(text.slice(...part));
      if (key) add(part, [part[0] + key[0].length, part[1]], 'skips', text.indexOf('(', match.index));
    }
  }
  // Playwright's test.skip(<condition>, '<reason>') in a test's body, a title and a body being no condition.
  for (const match of text.matchAll(/\btest\.(?:skip|fixme)\s*\(/g)) {
    const open = match.index + match[0].length - 1;
    const { parts: [first, second], end } = bracket(text, open);
    if (end === null || !first || /\{|=>|\bfunction\b/.test(text.slice(open, end))) continue;
    const compares = /!|[<>]|==|&&|\|\|/.test(text.slice(...first));
    const title = /^\s*['"`]/.test(text.slice(...first));
    const reason = !second || /^\s*(['"`])\s*\1\s*$/.test(text.slice(...second));
    if (compares || (reason && !title)) add([match.index, end + 1], first, 'skips', null);
  }
  // (<condition> ? test : test.skip)('x', ...) and its turned form.
  for (const match of text.matchAll(/\?\s*((?:it|test|describe|context|suite)(?:\.\w+)*)\s*:\s*((?:it|test|describe|context|suite)(?:\.\w+)*)\s*\)(?=\s*(?:\.each\s*)?\()/g)) {
    const [whole, yes, no] = match;
    const close = match.index + whole.length - 1;
    if (OFF.test(yes) === OFF.test(no)) continue;
    const off = OFF.test(yes) ? match.index + whole.indexOf(yes) + yes.length : match.index + whole.lastIndexOf(no) + no.length;
    add([off - OFF.exec(OFF.test(yes) ? yes : no)[0].length, off], [opening(text, close) + 1, match.index], OFF.test(yes) ? 'skips' : 'runs', nextCall(text, close + 1));
  }
  // it.skipIf(<condition>)('x', ...) and it.runIf(<condition>)('x', ...)
  for (const match of text.matchAll(/\b(?:it|test|describe|context|suite)(?:\.\w+)*\.(skipIf|runIf)\s*\(/g)) {
    const open = match.index + match[0].length - 1;
    const { end } = bracket(text, open);
    const stop = end === null ? text.length : end;
    add([match.index + match[0].lastIndexOf('.'), stop + 1], [open + 1, stop], match[1] === 'runIf' ? 'runs' : 'skips', nextCall(text, stop + 1));
  }
  // if (<condition>) t.skip(...), alone or in its block.
  for (const match of text.matchAll(/\bif\s*\(/g)) {
    const open = match.index + match[0].length - 1;
    const { end } = bracket(text, open);
    if (end === null) continue;
    const block = /^\s*\{/.exec(text.slice(end + 1));
    const stop = block ? bracket(text, end + block[0].length).end : text.indexOf(';', end);
    for (const skip of text.slice(0, stop === null || stop < 0 ? text.length : stop).matchAll(/(?<![\w$.])t\.(?:skip|fixme)\s*(?=\()/g)) {
      if (skip.index > end) add([skip.index, skip.index + skip[0].length], [open + 1, end], 'skips', null);
    }
  }
  return found;
}

/** Where the call that follows `at` in a blanked text opens, past a `.each(...)`, or -1 when none does. */
function nextCall(text, at) {
  const each = /^\s*\.(?:each|for)\s*\(/.exec(text.slice(at));
  const from = each ? bracket(text, at + each[0].length - 1).end : at - 1;
  const call = from === null ? null : /^\s*(?:\.\w+)*\s*\(/.exec(text.slice(from + 1));
  return call ? from + call[0].length : -1;
}

/**
 * True when every marker on the line, added to the test file `file`, is a guard, a skip that is computed:
 *
 *   test('x', { skip: <expression> }, ...)
 *   test.skip(<condition>) and test.skip(<condition>, '<reason>'), closed on the line, and test.fixme
 *   (<condition> ? test : test.skip)('x', ...) and its turned form
 *   it.skipIf(<condition>)('x', ...) and it.runIf(<condition>)('x', ...)
 *   if (<condition>) t.skip(...)
 *
 * A literal is no condition, so `{ skip: true }`, `{ skip: 'later' }` and `if (true) t.skip()` mute.
 */
function isGuard(line, file) {
  const text = blanked(String(line));
  if (text === null || !switchOffMarkers(file).includes(SWITCH_OFF_BY_LANGUAGE.js[0])) return false;
  const guards = guardsIn(text);
  const rest = guards.sort((a, b) => b.cut[0] - a.cut[0]).reduce((left, { cut }) => left.slice(0, cut[0]) + left.slice(cut[1]), text);
  return guards.length > 0 && !marked(rest, file);
}

/** The lines a zero-context unified diff of one file adds: [{ line, text }], 1-based in the new file. */
function parseAddedLines(diff) {
  const out = [];
  let oldLeft = 0;
  let newLeft = 0;
  let next = 0;
  for (const raw of String(diff).split('\n')) {
    if (oldLeft > 0 || newLeft > 0) {
      if (raw.startsWith('+')) {
        out.push({ line: next, text: raw.slice(1).replace(/\r$/, '') });
        next += 1;
        newLeft -= 1;
      } else if (raw.startsWith('-')) {
        oldLeft -= 1;
      } else if (raw.startsWith(' ')) {
        next += 1;
        oldLeft -= 1;
        newLeft -= 1;
      }
      continue;
    }
    const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(raw);
    if (!hunk) continue;
    oldLeft = hunk[1] === undefined ? 1 : Number(hunk[1]);
    next = Number(hunk[2]);
    newLeft = hunk[3] === undefined ? 1 : Number(hunk[3]);
  }
  return out;
}

module.exports = {
  SWITCH_OFF, SWITCH_OFF_BY_LANGUAGE, isSwitchOff, switchOffMarkers, isTestFile, normPath, parseAddedLines,
  blanked, bracket, guardsIn, holdsTests, isGuard, isScript, nextCall,
};
