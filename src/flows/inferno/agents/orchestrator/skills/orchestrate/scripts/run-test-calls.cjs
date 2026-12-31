'use strict';

/**
 * A JS or TS test file read as code (run-test-changes.cjs): its calls, those that run a test (run-test-rows.cjs), and
 * which of its code stands under a skip. How often it holds a piece of code there and elsewhere: run-test-bodies.cjs.
 *
 * A test is its code, and its title a name for it. So what a file runs is told by the code of its functions, however
 * the call around them is spelled: a wrapper of the host's own, a row of a table or a loop holds it as `test` does.
 * Every character of the file stands under one of four:
 *
 *   RUNS     no skip the reader knows
 *   TODO     a todo, which some runners run and some do not
 *   MAY_RUN  a skip that is computed, or that the file does not tell the value of
 *   OFF      a skip that is a literal
 *
 * A skip stands over the whole call of its test or group: `test.skip(`, `xit(`, a `skip` option, also one a const of
 * the file or a row of a table holds, `skipIf(`, a conditional callee, a const that holds one of those, and `t.skip()` in
 * the body. A `skip` handed to any other call is a word of the host's own.
 *
 * Code is compared bare of spaces, comments, semicolons, the kind of its quotes, its last commas and the brackets around
 * the one name an arrow takes, so a formatter changes nothing. A text that does not read as code to its end
 * (run-test-code.cjs) is read line by line, with `whole` false.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { codeOf } = require('./run-test-code.cjs');
const { blanked } = require('./run-test-files.cjs');
const { NAMED, PLAIN, WORDS, before, partsOf, rowsRun, tableRows, testsIn } = require('./run-test-rows.cjs');

const RUNS = 0;
const TODO = 1;
const MAY_RUN = 2;
const OFF = 3;

/** A call by a name and its chain, or on what another call, a table or a bracket gave, up to its bracket. */
const CALL = /(?:(?<![\w$])[A-Za-z_$][\w$]*(?:\s*\??\.\s*[\w$]+)*(?:<[^()]*>)?|[)\]`])\s*(?:\?\.\s*)?\(/g;
const KEYWORD = /^(?:if|for|while|switch|catch|function|return|await|typeof|with|super|import)\b/;
/** A name that skips the test it calls. */
const CROSSED = /^x(?:it|test|describe|context|suite|specify)$/;
const FALSY = /^\s*(?:false|0|null|undefined|''|""|``)\s*$/;
const CONDITIONAL = /\?\s*([\w$]+(?:\s*\.\s*\w+)*)\s*:\s*([\w$]+(?:\s*\.\s*\w+)*)\s*\)/g;
const SKIPS = /\.\s*(?:skip|fixme)$|^x(?:it|test|describe|context|suite|specify)$/;
const COMPARED = /[!<>]|==|&&|\|\|/;
/** The const a value is given to, up to that value. */
const CONST = /(?:const|let|var)\s+([\w$]+)\s*(?::[^=]*)?=\s*$/;
/** How a const that is a test is called behind its name, up to the bracket that opens: on its own, side by side, or over a `table`. */
const BY_NAME = /^(?:\s*\.\s*(?:concurrent|sequential|only|skip|todo|fails|fixme))*(?<table>\s*\.\s*(?:each|for))?\s*(?:<[^()]*>\s*)?\(/;
/** A const that holds a test, by its name or by one of two on a condition: its name, that condition, and the one or both. */
const GIVEN = /\b(?:const|let|var)\s+([\w$]+)\s*(?::[^=;\n]*)?=\s*(?:((?:(?!\b(?:const|let|var)\b)[^;])*?)\?(?![.?])\s*([\w$]+(?:\s*\.\s*\w+)*)\s*:)?\s*([\w$]+(?:\s*\.\s*\w+)*)[^\S\n]*(?=[;\n]|$)/g;

/** A test file's text: its lines, all of them as one text, that text blanked line by line, and where each line starts in both. */
function view(content) {
  const lines = content.split(/\r?\n/);
  const starts = [];
  lines.reduce((at, line) => { starts.push(at); return at + line.length + 1; }, 0);
  return { lines, starts, raw: lines.join('\n'), text: lines.map((line) => blanked(line) ?? line).join('\n') };
}

/** The brackets of a blanked `text`: `close` and `open`, each one's other half, and `inside`, the opening bracket around each character, or -1. */
function bracketsOf(text) {
  const [close, open, inside, stack] = [new Map(), new Map(), new Int32Array(text.length + 1).fill(-1), []];
  for (let at = 0; at < text.length; at += 1) {
    if (')]}'.includes(text[at]) && stack.length > 0) {
      open.set(at, stack[stack.length - 1]);
      close.set(stack.pop(), at);
    }
    if (stack.length > 0) inside[at] = stack[stack.length - 1];
    if ('([{'.includes(text[at])) stack.push(at);
  }
  return { close, open, inside };
}

/** Which way the literal `[from, to]` of a file goes, or null for a value that is computed, a template that is filled in too. */
function literally({ raw, text }, [from, to]) {
  const value = text.slice(from, to);
  return PLAIN.test(value) && !raw.slice(from, to).includes('${') ? !FALSY.test(value) : null;
}

/** How `value ? yes : no` skips the test it calls, `value` as [from, to], or null where it does not. */
function chosen(read, value, yes, no) {
  const [over, under] = [yes, no].map((name) => SKIPS.test(name));
  const on = over && under ? true : literally(read, value);
  if (!(over || under) || (on !== null && !(on ? over : under))) return null;
  return { state: on === null ? MAY_RUN : OFF, value, when: over ? 'skips' : 'runs' };
}

/** How vitest's `word`, skipIf or runIf, skips the test it is called for on the condition `value`, or null where it does not. */
function onlyIf(read, word, value = null) {
  const how = word === 'skipIf' ? ['.skip', ''] : ['', '.skip'];
  return value === null ? { state: MAY_RUN, value, when: how[0] === '' ? 'runs' : 'skips' } : chosen(read, value, ...how);
}

/** When `skip`, as `chosen` gives it, skips a test, in words that are the same however it is spelled, or '' where it is null. */
const whenOf = ({ raw }, skip) => (skip === null ? '' : skip.state === OFF ? 'always' : `${skip.when} ${skip.value === null ? '' : raw.slice(...skip.value).replace(/\s+/g, '')}`);

/**
 * The names a file gives a test by a const, each with `names`, those the test has itself, `skip`, how the const skips it, or
 * null, `on`, when it does in words, and `lines`, the first and the last it stands on.
 */
function givenIn(read) {
  const given = new Map();
  for (const { 0: said, 1: name, 2: condition, 3: yes, 4: no, index } of read.text.matchAll(GIVEN)) {
    const own = [yes, no].filter((path) => path !== undefined && NAMED.test(path.split('.')[0].trim()));
    if (own.length === 0) continue;
    const from = condition === undefined ? 0 : index + said.indexOf(condition, said.indexOf('=') + 1);
    // On a condition it is called by the one that runs, and the skip is told beside it.
    const path = condition === undefined ? no : own.find((one) => !SKIPS.test(one)) || own[0].split('.')[0].replace(/^x/, '');
    const skip = condition === undefined ? null : chosen(read, [from, from + condition.trimEnd().length], yes, no);
    given.set(name, { names: path.match(/[\w$]+/g), skip, on: SKIPS.test(path) ? 'always' : whenOf(read, skip), lines: [index, index + said.length].map(read.lineOf) });
  }
  return given;
}

/**
 * Whether the statement at `from`, whose call at `start` ends at `end`, shares the line of that call with nothing: what
 * stands before it may hand it out, and what stands behind it may skip.
 */
function ownLine({ text }, from, start, end) {
  const [line] = text.slice(start).split('\n', 1);
  return text.slice(text.lastIndexOf('\n', from - 1) + 1, from).trim() === '' && /^\s*;?\s*$/.test(line.slice(end + 1 - start));
}

/**
 * Whether a file gives the const `name` once and calls tests by it, and does nothing else with it: handed on by another
 * name, in a list, as an argument or out of the file, or given in two places, it may mute a test on whose line it does not stand.
 */
function onlyCalled({ text, close }, name) {
  let others = 0;
  for (const { index } of text.matchAll(new RegExp(`(?<![\\w$.])${name.replaceAll('$', '\\$')}(?![\\w$])`, 'g'))) {
    const at = index + name.length;
    const said = BY_NAME.exec(text.slice(at, at + 200));
    // A table is no test before it is called with one.
    const called = said && (!said.groups.table || /^\s*\(/.test(text.slice(close.get(at + said[0].length - 1) + 1)));
    if (!called) others += 1;
  }
  return others === 1;
}

/**
 * The calls of a file, by where their bracket opens: `start` and `end`, `names`, the callee's, none for a call on what stood
 * before it, `skip`, how the const that holds its callee skips it, or null, and `parts`. With them `makers`, the lines
 * that make such a const, each with its `name`, `on`, when it skips, and `alone`, whether the skipIf or runIf there is for the
 * tests of this file that are called by its name alone (`onlyCalled`), and `known`, each name a test may be called by here, with when that skips it.
 */
function callsIn(read) {
  const { text, close } = read;
  const [calls, makers, known] = [new Map(), new Map(), new Map()];
  const given = givenIn(read);
  const made = (name, { on, lines: [first, last] }, alone) => {
    for (let line = first; line <= last; line += 1) makers.set(line, { name, on, alone: alone && line === first });
  };
  for (const [name, one] of given) {
    known.set(name, one.on);
    made(name, one, false);
  }
  for (const { 0: callee, index } of text.matchAll(CALL)) {
    if (KEYWORD.test(callee)) continue;
    const open = index + callee.length - 1;
    const names = /^\w|^\$/.test(callee) ? callee.replace(/<[^]*>/, '').match(/[\w$]+/g) : [];
    const held = given.get(names[0]);
    const call = { start: index, open, end: close.get(open) ?? text.length, names: held ? [...held.names, ...names.slice(1)] : names, skip: held ? held.skip : null, parts: partsOf(read, open) };
    calls.set(open, call);
    if (!known.has(names[0])) known.set(names[0], '');
    if (held && held.own) made(names[0], held, true);
    // `const tillTest = test.skipIf(noTill);`
    const last = names[names.length - 1];
    const name = /^(?:skipIf|runIf)$/.test(last) && CONST.exec(text.slice(Math.max(0, index - 200), index));
    if (!name) continue;
    const skip = onlyIf(read, last, call.parts[0]);
    given.set(name[1], { names: call.names.slice(0, -1), skip, on: whenOf(read, skip), lines: [index, call.end].map(read.lineOf), own: ownLine(read, index - name[0].length, index, call.end) && onlyCalled(read, name[1]) });
    known.set(name[1], whenOf(read, skip));
  }
  return { calls, makers, known };
}

/**
 * What the options object at `open` says of its test: `state`, `mark`, where it says so, `value`, what it says there,
 * `keyed`, whether it names a skip, and `only`, where it mutes every other test. The last word holds, and what is spread
 * behind it may take it back.
 */
function optionOf(read, open) {
  const { raw, text } = read;
  let [state, mark, keyed, value, only] = [RUNS, open, false, null, null];
  for (const part of partsOf(read, open)) {
    const [, name, said] = /^['"]?(\w+)['"]?\s*(?::\s*([^]*))?$/.exec(raw.slice(...part)) || [];
    if (/^\.\.\./.test(text.slice(...part))) state = state === OFF ? MAY_RUN : state;
    const at = [said === undefined ? part[0] : part[1] - said.length, part[1]];
    const on = said === undefined ? null : literally(read, at);
    if (name === 'only' && on !== false) [only] = part;
    if (name !== 'skip' && (name !== 'todo' || state > TODO)) continue;
    [state, mark, keyed, value] = [on === false ? RUNS : name === 'todo' ? TODO : on === true ? OFF : MAY_RUN, part[0], true, at];
  }
  return { state, mark, keyed, value, only };
}

/**
 * The skips the objects of a file hold, each as { from, to, state, mark, value, when, call }: what it stands over, how,
 * where it stands, its condition, that it skips where that holds, and, for one of a test by its own name, where the call
 * opens that holds its title. An `only` skips no test of its own, so its `state` is RUNS.
 *
 * An option stands over the call of its test, over its row of a table, or over its own object where that is the row, and one
 * a const holds over each of those the name of that const stands in.
 */
function optionSkips(read, reach) {
  const { text, close, inside, calls, tests, runs } = read;
  const found = [];
  const mixed = new Map();
  /** Whether the list at `open` is a row, its options beside its title and its body: a table of objects holds a test in each. */
  const isRow = (open) => {
    if (!mixed.has(open)) mixed.set(open, text[open] === '[' && partsOf(read, open).some(([from]) => text[from] !== '{'));
    return mixed.get(open);
  };
  const over = (open, state, mark, value, rows = null) => {
    // Only the call of a test takes a skip as its option: `list({ skip: 20 })` leaves out the first page.
    if (tests.has(open)) {
      // What the loop itself holds runs for each row without a skip, and what a row holds by the skip of that row.
      found.push({ from: calls.get(open).start, to: reach(open), state: rows ? RUNS : state, mark, value, when: 'skips', call: tests.get(open).own ? open : undefined, rows });
      for (const { at: [from, to], skip } of rows || []) if (skip) found.push({ from, to, state: MAY_RUN, mark: skip[0], value: skip, when: 'skips' });
    } else if (isRow(open)) found.push({ from: open, to: close.get(open), state, mark, value, when: 'skips' });
    else return false;
    return true;
  };
  for (const [open, end] of close) {
    if (text[open] !== '{') continue;
    const { state, mark, value, only } = optionOf(read, open);
    if (only !== null) over(inside[open], RUNS, only, null);
    if (state === RUNS) continue;
    const name = CONST.exec(text.slice(Math.max(0, open - 200), open));
    if (!name) {
      const holder = inside[open];
      if (over(holder, state, mark, value, state === MAY_RUN && tests.has(holder) ? tableRows(read, calls.get(holder).start, value) : null)) continue;
      if (text[holder] === '[') found.push({ from: open, to: end, state, mark, value, when: 'skips' });
      // `{ title: 'pays', options: { skip: true }, run: pay }`
      const key = text[holder] === '{' && /([\w$]+)\s*:\s*$/.exec(text.slice(Math.max(0, open - 80), open));
      if (key && runs.keys.has(key[1])) found.push({ from: holder, to: close.get(holder), state, mark, value, when: 'skips' });
      continue;
    }
    const said = name[1].replaceAll('$', '\\$');
    for (const { index } of text.matchAll(new RegExp(`(?<![\\w$.])${said}(?=\\s*[,)\\]}])|(?<=\\.\\.\\.)${said}\\b`, 'g'))) {
      const spread = text[index - 1] === '.';
      // Beside a skip of the object it is spread in, no order is read.
      if (spread) over(inside[inside[index]], optionOf(read, inside[index]).keyed ? MAY_RUN : state, index, [index, index + name[1].length]);
      else over(inside[index], state, index, [index, index + name[1].length]);
    }
  }
  return found;
}

/**
 * Where the statement of the call `[start, end]` begins and ends with the `if` around it, `when`, the condition of that one
 * or null, and `sure`, whether nothing stands before it. Null when it is part of another.
 */
function statementOf({ text, close, open: opens, inside }, start, end) {
  let block = inside[start];
  let from = start;
  while (from > block + 1 && text[from - 1] !== ';' && text[from - 1] !== '}') from -= 1;
  const lead = text.slice(from, start).replace(/\b(?:return|await)\b/g, '').trim();
  if (lead !== '' && !/^if\s*\([^]*\)$/.test(lead)) return null;
  let to = end + 1 + /^\s*;?/.exec(text.slice(end + 1))[0].length;
  const condition = block < 0 ? undefined : opens.get(text.slice(0, block).trimEnd().length - 1);
  const when = condition === undefined ? null : /\bif\s*$/.exec(text.slice(0, condition));
  if (when) [from, to, block] = [when.index, close.get(block) + 1, inside[when.index]];
  const asked = when || lead !== '' ? text.indexOf('(', from) : -1;
  return { from, to, when: asked < 0 ? null : [asked + 1, close.get(asked)], sure: asked < 0 && text.slice(block + 1, from).trim() === '' };
}

/**
 * The skips in the bodies of tests, `t.skip()` and Playwright's `test.skip(<condition>, '<reason>')`, each as
 * `optionSkips` gives it, over the test around it, and with `cut`, its statement, which is no code of that test.
 * Outside any test it stands over the whole file. One behind a condition or another statement may not come to run.
 */
function bodySkips(read) {
  const { text, inside, calls, tests } = read;
  const found = [];
  const around = (open) => (open < 0 || tests.has(open) ? calls.get(open) : around(inside[open]));
  for (const { start, end, names, parts } of calls.values()) {
    const said = parts.map((part) => text.slice(...part));
    const own = NAMED.test(names[0]);
    if (names.length !== 2 || !/^(?:skip|fixme|todo)$/.test(names[1]) || !(own || /^(?:t|ctx|this)$/.test(names[0])) || said.length > (own ? 2 : 1)) continue;
    // By a test's own name it is a test: with a title alone one without a body, and with a name and a body one that is called by both.
    if (said.some((part) => /=>|\bfunction\b|\{/.test(part)) || (own && (WORDS.test(said[0]) || (said.length === 2 && !WORDS.test(said[1]) && !COMPARED.test(said[0]))))) continue;
    const statement = statementOf(read, start, end);
    const holder = around(inside[start]);
    if (!statement || (!holder && inside[start] !== -1)) continue;
    const literal = !own || said.length === 0 || literally(read, parts[0]) !== null;
    found.push({
      from: holder ? holder.start : 0, to: holder ? holder.end : text.length, mark: start, state: names[1] === 'todo' ? TODO : literal && statement.sure ? OFF : MAY_RUN,
      value: statement.when || (literal ? null : parts[0]), when: 'skips', cut: [statement.from, statement.to],
    });
  }
  return found;
}

/** Every skip of a file, as `optionSkips` and `bodySkips` give them. */
function skipsOf(read) {
  const { text, close, open: opens, calls, tests } = read;
  // A call on what stood before it begins at the bracket or quote that closed that.
  const next = new Map([...calls.values()].filter(({ names }) => names.length === 0).map((call) => [call.start, call]));
  /** Where the calls end that are made on what the call opening at `open` gave. */
  const reach = (open) => {
    let end = close.get(open) ?? text.length;
    while (next.has(end) && next.get(end).end > end) ({ end } = next.get(end));
    return end;
  };
  const found = [...optionSkips(read, reach), ...bodySkips(read)];
  const inBody = new Set(found.map(({ cut, mark }) => (cut ? mark : -1)));
  const last = (open) => {
    let at = open;
    while (next.has(close.get(at))) at = next.get(close.get(at)).open;
    return at;
  };
  const add = (from, open, state, word, { value = null, when = 'skips', own = true } = {}) => {
    found.push({ from, to: reach(open), state, mark: from + Math.max(0, text.slice(from, open).search(word)), value, when, call: own ? last(open) : undefined });
  };
  for (const { start, open, names: [name, ...how], parts, skip } of calls.values()) {
    const end = how[how.length - 1];
    const own = [name, ...how].some((word) => NAMED.test(word));
    if (inBody.has(start) || !(own || tests.has(open))) continue;
    if (skip) add(start, open, skip.state, /^/, skip);
    if (end === 'skipIf' || end === 'runIf') {
      const when = onlyIf(read, end, parts[0]);
      if (when) add(start, open, when.state, /\b(?:skipIf|runIf)\s*$/, { ...when, own });
    } else if (CROSSED.test(name) || how.some((word) => word === 'skip' || word === 'fixme')) add(start, open, OFF, /\b(?:skip|fixme)\b/, { own });
    else if (how.includes('todo')) add(start, open, TODO, /\btodo\b/, { own });
    if (own && how.some((word) => word === 'only' || word === 'fails')) add(start, open, RUNS, /\b(?:only|fails)\b/);
  }
  for (const match of text.matchAll(CONDITIONAL)) {
    const end = match.index + match[0].length - 1;
    const from = opens.get(end) ?? match.index;
    const skip = next.has(end) ? chosen(read, [from + 1, match.index], match[1], match[2]) : null;
    if (skip) add(from, next.get(end).open, skip.state, /\.\s*(?:skip|fixme)\b/, skip);
  }
  // A table written as a template: test.skip.each`...`('title', body).
  for (const match of text.matchAll(/\.\s*(?:skip|fixme)\b(?:\s*\.\s*\w+)*\s*`[^`]*`/g)) {
    const end = match.index + match[0].length - 1;
    if (next.has(end)) add(match.index, next.get(end).open, OFF, /\b(?:skip|fixme)\b/);
  }
  return found;
}

/** Gives the skips that stand over a place of a file, out of its `skips`, the inner ones first, without a look at each. */
function overOf(skips) {
  const sorted = [...skips].sort((one, two) => one.from - two.from || two.to - one.to);
  const starts = sorted.map(({ from }) => from);
  const [around, open] = [[], []];
  sorted.forEach(({ from }, index) => {
    while (open.length > 0 && sorted[open[open.length - 1]].to < from) open.pop();
    around.push(open.length > 0 ? open[open.length - 1] : -1);
    open.push(index);
  });
  return (place) => {
    const found = [];
    for (let index = before(starts, place + 1) - 1; index >= 0; index = around[index]) if (place <= sorted[index].to) found.push(sorted[index]);
    return found;
  };
}

/**
 * The code of a file bare of what a formatter changes, `said`, with `at`, where each character of it stood in the file.
 * `cuts` are left out of it.
 */
function bare({ raw, text }, cuts) {
  const [said, at] = [[], []];
  const skipped = new Map(cuts);
  let quote = '';
  for (let i = 0; i < text.length; i += 1) {
    if (skipped.has(i) && quote === '') i = Math.max(i, skipped.get(i));
    const held = quote !== '' && text[i] !== quote ? raw[i] : text[i];
    if (i >= text.length || /\s/.test(held) || (held === ';' && quote === '')) continue;
    if ('\'"`'.includes(text[i])) quote = quote === '' ? text[i] : quote === text[i] ? '' : quote;
    const last = said[said.length - 1];
    if ('\'"`'.includes(held) && last === '\\') { said.pop(); at.pop(); }
    if (quote === '' && last === ',' && ')]}'.includes(held)) { said.pop(); at.pop(); }
    // `(card) => ...` and `card => ...` are one.
    if (held === '>' && quote === '' && last === '=' && said[said.length - 2] === ')') {
      let from = said.length - 3;
      while (from > 0 && /[\w$]/.test(said[from])) from -= 1;
      if (said[from] === '(' && from < said.length - 3) for (const list of [said, at]) { list.splice(-2, 1); list.splice(from, 1); }
    }
    said.push('\'"`'.includes(held) ? '\'' : held);
    at.push(i);
  }
  return { said: said.join(''), at };
}

/** What a component holds beside its markup, `front`, what stands between its fences, or a script or a sheet, `tag`, with what stands `inner` it, and a comment, which may name such a tag and opens none. */
const BLOCK = /<!--[\s\S]*?-->|^---[^\S\n]*\n(?<front>[\s\S]*?)(?=\n---)|<(?<tag>script|style)\b[^>]*(?<!\/)>(?<inner>[\s\S]*?)(?=<\/\k<tag>>)/g;
const [REMARK, SHEET_REMARK] = [/<!--[\s\S]*?-->|^[^\S\n]*\/\/[^\n]*/gm, /\/\*[\s\S]*?\*\//g];
/**
 * The `text` of a file that does not read as code to its end, as a component, whose markup is none. Line by line a comment would stay in it: each word a name
 * that the file says, and each path, "`./cart.test.ts` holds this", a file that it takes. So each script is read by itself, and no comment stays.
 * A test says such a tag in quotes, or in a template, that are still open there, and what stands behind that is no script: it stays as it is read by its lines.
 */
function besideMarkup({ raw, text }) {
  const bareOf = (some, remark) => some.replace(remark, (held) => held.replace(/[^\n]/g, ' '));
  let [said, at, quotes] = ['', 0, 0];
  for (const { index, 0: { length }, groups: { front, tag, inner } } of text.matchAll(BLOCK)) {
    const own = front ?? inner;
    if (own === undefined) continue;
    const [from, to] = [index + length - own.length, index + length];
    const beside = bareOf(text.slice(at, from), REMARK);
    quotes += beside.split('`').length - 1;
    // A line with a quote by itself, `<p>Don't</p>`, stands here with all its quotes.
    const line = beside.slice(beside.lastIndexOf('\n') + 1);
    const isSaid = [quotes, ...['\'', '"'].map((quote) => line.split(quote).length - 1)].some((many) => many % 2 === 1);
    const code = tag === 'style' ? bareOf(own, SHEET_REMARK) : !isSaid && codeOf(raw.slice(from, to))?.text;
    said += `${beside}${code || own}`;
    at = to;
  }
  return said + bareOf(text.slice(at), REMARK);
}

/** The text `content` of any file as code: what `view` gives of it, `whole`, whether it reads so to its end, its brackets, and `lineOf`. */
function readCode(content) {
  const seen = view(content);
  const code = codeOf(seen.raw);
  const read = { ...seen, whole: code !== null, text: code === null ? besideMarkup(seen) : code.text, lineOf: (offset) => before(seen.starts, offset + 1) };
  return Object.assign(read, bracketsOf(read.text));
}

/**
 * A test file's text `content` as code: what `readCode` gives of it, `calls` and `makers`, `tests` and `steps`,
 * `stepsAt`, those a character stands in, `runs`, what is run of a row, `skips` and `skipsOver` a place, `state`, how each of its characters
 * stands, `said` and `at`, and `lineOf`, the line of a character, 1-based.
 */
function readTests(content) {
  const read = readCode(content);
  Object.assign(read, callsIn(read));
  Object.assign(read, testsIn(read));
  const ends = read.steps.map(([, to]) => to);
  read.stepsAt = (offset) => [read.steps[before(ends, offset)]].find((held) => held && held[0] < offset);
  read.runs = rowsRun(read);
  read.skips = skipsOf(read);
  read.skipsOver = overOf(read.skips);
  read.state = new Uint8Array(read.text.length + 1);
  for (const { from, to, state } of read.skips) for (let at = from; at <= to; at += 1) if (read.state[at] < state) read.state[at] = state;
  return Object.assign(read, bare(read, read.skips.flatMap(({ cut }) => (cut ? [cut] : []))));
}

/**
 * The lines of a file on which a test by its own name is switched off, also where no line says so by itself, since its
 * call goes on over several: each with `first`, the line that call begins on, `guards`, its skips when all that stands
 * there is computed, else null, and `tables`, for each skip of a call there the rows that tell it, if a table does.
 */
function markedLines({ text, skips, lineOf }) {
  const found = new Map();
  for (const skip of skips) {
    const line = lineOf(skip.mark);
    const held = found.get(line) || { first: line, guards: [], tables: [], own: false };
    if (skip.call !== undefined) {
      [held.first, held.own] = [Math.min(held.first, lineOf(skip.from)), true];
      held.tables.push(skip.rows);
    }
    // A literal that something behind it may take back is no guard, nor is a template that is filled in.
    const guards = (skip.state === MAY_RUN || skip.rows) && skip.call !== undefined && skip.value !== null && !PLAIN.test(text.slice(...skip.value));
    held.guards = held.guards !== null && guards ? [...held.guards, skip] : null;
    found.set(line, held);
  }
  return new Map([...found].filter(([, { own }]) => own));
}

/** The code of `[from, to]` of a file, bare of what a formatter changes. */
const bareAt = (read, [from, to]) => read.said.slice(before(read.at, from), before(read.at, to));

module.exports = { MAY_RUN, OFF, bareAt, markedLines, readCode, readTests, view };
