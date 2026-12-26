'use strict';

/**
 * A JS or TS test file read as code (run-test-changes.cjs): its calls, which of its code stands under a skip, and
 * how often it holds a piece of code there and elsewhere.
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
 * the file or a row of a table holds, `skipIf(`, a conditional callee, and `t.skip()` in the body.
 *
 * Code is compared bare of spaces, comments, semicolons, the kind of its quotes and its last commas, so a formatter
 * changes nothing. A text that does not read as code to its end (run-test-code.cjs) is read line by line, with `whole` false.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { codeOf } = require('./run-test-code.cjs');
const { blanked } = require('./run-test-files.cjs');

const RUNS = 0;
const TODO = 1;
const MAY_RUN = 2;
const OFF = 3;

/** A call by a name and its chain, or on what another call, a table or a bracket gave, up to its bracket. */
const CALL = /(?:(?<![\w$])[A-Za-z_$][\w$]*(?:\s*\??\.\s*[\w$]+)*(?:<[^()]*>)?|[)\]`])\s*(?:\?\.\s*)?\(/g;
const KEYWORD = /^(?:if|for|while|switch|catch|function|return|await|typeof|with|super|import)\b/;
/** A name a test or a group is called by, and one that skips it. */
const NAMED = /^[xf]?(?:it|test|describe|context|suite|specify)$/;
const CROSSED = /^x(?:it|test|describe|context|suite|specify)$/;
const WORDS = /^\s*(['"`])\s*\1\s*$/;
const PLAIN = /^\s*(?:(['"`])\s*\1|-?\d[\w.]*|true|false|null|undefined)?\s*$/;
const FALSY = /^\s*(?:false|0|null|undefined|''|""|``)\s*$/;
const FUNCTION = /=>|\bfunction\b/;
const CONDITIONAL = /\?\s*([\w$]+(?:\s*\.\s*\w+)*)\s*:\s*([\w$]+(?:\s*\.\s*\w+)*)\s*\)/g;
const SKIPS = /\.\s*(?:skip|fixme)$/;
const COMPARED = /[!<>]|==|&&|\|\|/;
/** The const an object is given to, up to that object. */
const CONST = /(?:const|let|var)\s+([\w$]+)\s*(?::[^=]*)?=\s*$/;

/** A test file's text: its lines, all of them as one text, that text blanked line by line, and where each line starts in both. */
function view(content) {
  const lines = content.split(/\r?\n/);
  const starts = [];
  lines.reduce((at, line) => { starts.push(at); return at + line.length + 1; }, 0);
  return { lines, starts, raw: lines.join('\n'), text: lines.map((line) => blanked(line) ?? line).join('\n') };
}

/** How many of the ascending `list` are less than `value`. */
function before(list, value) {
  let [low, high] = [0, list.length];
  while (low < high) {
    const mid = (low + high) >> 1;
    if (list[mid] < value) low = mid + 1;
    else high = mid;
  }
  return low;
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

/** The parts the bracket at `open` holds between its own commas, blank ones left out, each as [from, to] without the spaces around it. */
function partsOf({ text, close }, open) {
  const end = close.get(open) ?? text.length;
  const parts = [];
  for (let from = open + 1, at = open + 1; at <= end; at += 1) {
    if (at < end && close.has(at)) at = close.get(at);
    else if (at === end || text[at] === ',') {
      const said = text.slice(from, at);
      if (said.trim() !== '') parts.push([from + said.search(/\S/), from + said.trimEnd().length]);
      from = at + 1;
    }
  }
  return parts;
}

/** Which way the literal `[from, to]` of a file goes, or null for a value that is computed, a template that is filled in too. */
function literally({ raw, text }, [from, to]) {
  const value = text.slice(from, to);
  return PLAIN.test(value) && !raw.slice(from, to).includes('${') ? !FALSY.test(value) : null;
}

/** The calls of a file, by where their bracket opens: `start` and `end`, `names`, the callee's, none for a call on what stood before it, and `parts`. */
function callsIn(read) {
  const { text, close } = read;
  const calls = new Map();
  for (const { 0: callee, index } of text.matchAll(CALL)) {
    if (KEYWORD.test(callee)) continue;
    const open = index + callee.length - 1;
    const names = /^\w|^\$/.test(callee) ? callee.replace(/<[^]*>/, '').match(/[\w$]+/g) : [];
    calls.set(open, { start: index, open, end: close.get(open) ?? text.length, names, parts: partsOf(read, open) });
  }
  return calls;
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
 * An option stands over its call, over its row of a table, or over its own object where that is the row, and one a const
 * holds over each of those the name of that const stands in.
 */
function optionSkips(read, reach) {
  const { text, close, inside, calls } = read;
  const found = [];
  const over = (open, state, mark, value) => {
    const call = calls.get(open);
    if (call) found.push({ from: call.start, to: reach(open), state, mark, value, when: 'skips', call: call.names.some((name) => NAMED.test(name)) ? open : undefined });
    // A row holds its options beside its title and its body, a table of objects holds a test in each.
    else if (text[open] === '[' && partsOf(read, open).some(([from]) => text[from] !== '{')) found.push({ from: open, to: close.get(open), state, mark, value, when: 'skips' });
    else return false;
    return true;
  };
  for (const [open, end] of close) {
    if (text[open] !== '{') continue;
    const { state, mark, value, only } = optionOf(read, open);
    if (only !== null && calls.has(inside[open])) over(inside[open], RUNS, only, null);
    if (state === RUNS) continue;
    const name = CONST.exec(text.slice(Math.max(0, open - 200), open));
    if (!name) {
      if (!over(inside[open], state, mark, value) && text[inside[open]] === '[') found.push({ from: open, to: end, state, mark, value, when: 'skips' });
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
  const { text, inside, calls } = read;
  const found = [];
  for (const { start, end, names, parts } of calls.values()) {
    const said = parts.map((part) => text.slice(...part));
    const own = NAMED.test(names[0]);
    if (names.length !== 2 || !/^(?:skip|fixme|todo)$/.test(names[1]) || !(own || /^(?:t|ctx|this)$/.test(names[0])) || said.length > (own ? 2 : 1)) continue;
    // By a test's own name it is a test: with a title alone one without a body, and with a name and a body one that is called by both.
    if (said.some((part) => /=>|\bfunction\b|\{/.test(part)) || (own && (WORDS.test(said[0]) || (said.length === 2 && !WORDS.test(said[1]) && !COMPARED.test(said[0]))))) continue;
    const statement = statementOf(read, start, end);
    const holder = [...calls.values()].filter((call) => call.start < start && call.end > end && (call.names.some((name) => NAMED.test(name)) || (call.parts.length > 1 && WORDS.test(text.slice(...call.parts[0]))))).pop();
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
  const { text, close, open: opens, calls } = read;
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
  for (const { start, open, names: [name, ...how], parts } of calls.values()) {
    const end = how[how.length - 1];
    const own = [name, ...how].some((word) => NAMED.test(word));
    if (inBody.has(start) || !(own || (parts.length > 1 && WORDS.test(text.slice(...parts[0]))))) continue;
    if (end === 'skipIf' || end === 'runIf') {
      const on = parts.length > 0 ? literally(read, parts[0]) : null;
      if (on !== (end === 'runIf')) add(start, open, on === null ? MAY_RUN : OFF, /\b(?:skipIf|runIf)\s*$/, { value: parts[0] || null, when: end === 'skipIf' ? 'skips' : 'runs', own });
    } else if (CROSSED.test(name) || how.some((word) => word === 'skip' || word === 'fixme')) add(start, open, OFF, /\b(?:skip|fixme)\b/, { own });
    else if (how.includes('todo')) add(start, open, TODO, /\btodo\b/, { own });
    if (own && how.some((word) => word === 'only' || word === 'fails')) add(start, open, RUNS, /\b(?:only|fails)\b/);
  }
  for (const match of text.matchAll(CONDITIONAL)) {
    const end = match.index + match[0].length - 1;
    const [yes, no] = [match[1], match[2]].map((name) => SKIPS.test(name));
    if (!next.has(end) || !(yes || no)) continue;
    const from = opens.get(end) ?? match.index;
    const on = yes && no ? true : literally(read, [from + 1, match.index]);
    if (on === null || (on ? yes : no)) add(from, next.get(end).open, on === null ? MAY_RUN : OFF, /\.\s*(?:skip|fixme)\b/, { value: [from + 1, match.index], when: yes ? 'skips' : 'runs' });
  }
  // A table written as a template: test.skip.each`...`('title', body).
  for (const match of text.matchAll(/\.\s*(?:skip|fixme)\b(?:\s*\.\s*\w+)*\s*`[^`]*`/g)) {
    const end = match.index + match[0].length - 1;
    if (next.has(end)) add(match.index, next.get(end).open, OFF, /\b(?:skip|fixme)\b/);
  }
  return found;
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
    said.push('\'"`'.includes(held) ? '\'' : held);
    at.push(i);
  }
  return { said: said.join(''), at };
}

/**
 * A test file's text `content` as code: what `view` gives of it, `whole`, the brackets, `calls`, `skips`, `state`, how each
 * of its characters stands, `said` and `at`, and `lineOf`, the line of a character, 1-based.
 */
function readTests(content) {
  const seen = view(content);
  const code = codeOf(seen.raw);
  const read = { ...seen, whole: code !== null, text: code === null ? seen.text : code.text, lineOf: (offset) => before(seen.starts, offset + 1) };
  Object.assign(read, bracketsOf(read.text));
  read.calls = callsIn(read);
  read.skips = skipsOf(read);
  read.state = new Uint8Array(read.text.length + 1);
  for (const { from, to, state } of read.skips) for (let at = from; at <= to; at += 1) if (read.state[at] < state) read.state[at] = state;
  return Object.assign(read, bare(read, read.skips.flatMap(({ cut }) => (cut ? [cut] : []))));
}

/** What the function `[from, to]` of a file runs, its block or its expression, as [from, to]: all of it when it is none. */
function bodyOf({ text, close }, [from, to]) {
  let at = from;
  if (/^(?:async\s+)?function\b/.test(text.slice(from, to))) at = text.indexOf('{', close.get(text.indexOf('(', from)));
  else {
    while (at < to && !text.startsWith('=>', at)) at = close.has(at) ? close.get(at) + 1 : at + 1;
    at = at < to ? at + 2 + text.slice(at + 2).search(/\S/) : from;
  }
  return at < from || at >= to ? [from, to] : [at, to];
}

/**
 * The lines of a file on which a test by its own name is switched off, also where no line says so by itself, since its
 * call goes on over several: each with `first`, the line that call begins on, and `guards`, its skips when all that stands
 * there is computed, else null.
 */
function markedLines({ text, skips, lineOf }) {
  const found = new Map();
  for (const skip of skips) {
    const line = lineOf(skip.mark);
    const held = found.get(line) || { first: line, guards: [], own: false };
    if (skip.call !== undefined) [held.first, held.own] = [Math.min(held.first, lineOf(skip.from)), true];
    // A literal that something behind it may take back is no guard, nor is a template that is filled in.
    const guards = skip.state === MAY_RUN && skip.call !== undefined && skip.value !== null && !PLAIN.test(text.slice(...skip.value));
    held.guards = held.guards !== null && guards ? [...held.guards, skip] : null;
    found.set(line, held);
  }
  return new Map([...found].filter(([, { own }]) => own));
}

/** The code of `[from, to]` of a file, bare of what a formatter changes. */
const bareAt = (read, [from, to]) => read.said.slice(before(read.at, from), before(read.at, to));

/**
 * The code of `[from, to]` of a file as `placesOf` looks for it, '' for an empty body. The same steps stand in a block,
 * behind an arrow and under a name of their own: `{ return pay(); }`, `pay()` and `pay` are one.
 */
function codeAt(read, part) {
  const said = bareAt(read, part);
  return (said.startsWith('{') ? said.slice(1, -1) : said).replace(/^(?:return|await)+/, '').replace(/^([\w$.]+)\((?:t|ctx)?\)$/, '$1');
}

/**
 * What the brackets of a file hold that may run as a test, each as { open, own, code }: `open`, where its bracket
 * opens, `own`, whether that is a call by the name of a test, and `code`, that of the body of a function, or the name or
 * the call that gives one, by `open`. It stands in a call behind a title, in a row of a table, or in an object.
 */
function bodiesIn(read) {
  if (read.bodies) return read.bodies;
  const { text, close, calls } = read;
  const found = [];
  for (const open of close.keys()) {
    const call = calls.get(open);
    const own = call !== undefined && call.names.some((name) => NAMED.test(name));
    const parts = call ? call.parts : partsOf(read, open);
    const runs = parts.map(([from, to], index) => {
      const said = text.slice(from, to);
      const key = text[open] === '{' ? /^[\w$]+\s*:\s*/.exec(said) : null;
      if (text[open] === '{' && !key) return null;
      const at = from + (key ? key[0].length : 0);
      if (!key && index === 0 && !(own && (parts.length === 1 || FUNCTION.test(said)))) return null;
      return /^[A-Za-z_$(]/.test(text.slice(at, to)) && !PLAIN.test(text.slice(at, to)) ? [at, to] : null;
    }).filter(Boolean);
    // Any call takes a name behind another value: only a title or a function tells one that may be a test's.
    if (call && !own && !WORDS.test(text.slice(...(parts[0] || [0, 0]))) && !runs.some((part) => FUNCTION.test(text.slice(...part)))) continue;
    for (const part of runs) found.push({ open, own, code: codeAt(read, bodyOf(read, part)) });
  }
  read.bodies = found.sort((one, two) => one.open - two.open);
  return found;
}

/** Where the file `read` holds `code` as a whole body, argument or value, as offsets of its text. */
function placesOf({ said, at }, code) {
  const found = [];
  for (let i = said.indexOf(code); i !== -1; i = said.indexOf(code, i + 1)) {
    if (/[(,[:>{](?:return|await)*$/.test(said.slice(Math.max(0, i - 12), i)) && /^(?:\((?:t|ctx)?\))?[),\]}]/.test(said.slice(i + code.length, i + code.length + 6))) found.push(at[i]);
  }
  return found;
}

/** How often the file `read` holds `code` under RUNS, TODO, MAY_RUN and OFF. */
function count(read, code) {
  const found = [0, 0, 0, 0];
  for (const place of placesOf(read, code)) found[read.state[place]] += 1;
  return found;
}

/** The conditions each `code` of the file `read` stands under that may run, one text for each. */
function conditionsOf(read, code) {
  return placesOf(read, code).filter((place) => read.state[place] === MAY_RUN).map((place) => read.skips
    .filter(({ from, to, state }) => state === MAY_RUN && from <= place && place <= to)
    .map(({ value, when }) => `${when} ${value === null ? '' : read.raw.slice(...value).replace(/\s+/g, '')}`).sort().join('; '));
}

module.exports = { NAMED, OFF, WORDS, bareAt, before, bodiesIn, conditionsOf, count, markedLines, partsOf, readTests, view };
