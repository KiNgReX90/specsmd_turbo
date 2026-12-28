'use strict';

/**
 * The rows a JS or TS test file (run-test-calls.cjs) runs its tests over (run-test-gone.cjs): each is a test of its own, and
 * its call stays as it was when one goes.
 *
 * A table is what stands in the head of a loop, is given to `each` or `for`, or is called on by `forEach` and its like, around a
 * test or around its groups. Its rows stand there, or in a const of the file that is named there. A function of the file that holds
 * a test runs it for each call, so what it is handed there is a row too. A row is told by the title its test gets of it, by a
 * name, a place, a template or a pattern, and by its own literals where the file does not show that.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { bareAt } = require('./run-test-calls.cjs');
const { unquoted } = require('./run-test-code.cjs');
const { FUNCTION, WORDS, lastSaid, partsOf } = require('./run-test-rows.cjs');

/** What runs the statement behind its brackets, up to those. */
const HEADED = /(?<![\w$.])(?:for|if|while)\s*(?:await\s*)?$/;
/** What stands before a call whose value is not used. */
const UNUSED = /(?:\bvoid\s+)?$/;
/** The head of a loop up to its table, with what it names of a row. */
const HEAD = /^\s*(?:const|let|var)\s+(\{[^{}]*\}|\[[^[\]]*\]|[\w$]+)\s+of\b/;
/** A method that calls what it is given for each row of the list it is called on. */
const CALLS_EACH = /^(?:forEach|map|flatMap)$/;
/** What names a function of a file, up to what it takes. */
const NAMES = /\bfunction\s+([\w$]+)\s*(?:<[^()]*>)?\s*$|\b(?:const|let|var)\s+([\w$]+)\s*(?::[^=;\n]*)?=\s*(?:async\b\s*)?(?:function\b\s*[\w$]*\s*)?(?:<[^()]*>\s*)?$/;
/** What one of the things a function takes is called, or what it takes of it. */
const TAKEN = /^(?:\{[^{}]*\}|\[[^[\]]*\]|[\w$]+)/;
/** What a function takes first. */
const TAKES = /^(?:async\b\s*)?(?:function\b[^(]*)?\(?\s*(\{[^{}]*\}|\[[^[\]]*\]|[\w$]+)/;
/** The type of a const, which may hold its fields: `{ name: string; input: number }[]`. */
const TYPE = String.raw`(?::(?:\{(?:[^{}]|\{[^{}]*\})*\}|=>|[^=;\n{}])*)?`;
const CONST = new RegExp(String.raw`\b(?:const|let|var)\s+([\w$]+)\s*${TYPE}=(?![=>])\s*`, 'g');
const PUSHED = /(?<![\w$.])([\w$]+)\s*\.\s*push\s*\(/g;
/** A list a file hands on: another one may run its tests over it. */
const HANDED = new RegExp(String.raw`\bexport\s+(?:const|let|var)\s+([\w$]+)\s*${TYPE}=\s*(?=\[)`, 'g');
const QUOTED = /(['"`])\s*\1/g;

const escaped = (name) => name.replaceAll('$', '\\$');

/** The literals in `[from, to]` of a file, without their quotes. */
const literalsAt = ({ raw, text }, [from, to]) => [...text.slice(from, to).matchAll(QUOTED)].map(({ 0: held, index }) => unquoted(raw.slice(from + index, from + index + held.length)));

/** What the literal `[from, to]` of a file says, or null where a value stands that the file does not show. */
function saidAt({ raw, text }, [from, to]) {
  const said = raw.slice(from, to);
  if (WORDS.test(text.slice(from, to))) return said.includes('${') ? null : unquoted(said);
  return /^(?:-?\d[\d._]*|true|false|null)$/.test(said) ? said : null;
}

/** Where the expression begins that a method is called on, `dot` the one before that method: a name, its chain and their brackets. */
function chainFrom({ text, open: opens }, dot) {
  let from = text[dot - 1] === '?' ? dot - 1 : dot;
  for (;;) {
    const last = lastSaid(text, from);
    if (opens.has(last)) {
      from = opens.get(last);
      if (!/[\w$)\]]/.test(text[from - 1] || '')) return from;
      continue;
    }
    from = last + 1 - /[\w$]*$/.exec(text.slice(Math.max(0, last - 79), last + 1))[0].length;
    const before = lastSaid(text, from);
    if (text[before] !== '.' || from > last) return from;
    from = text[before - 1] === '?' ? before - 1 : before;
  }
}

/** What a file gives each of its names, by name: where the value of a const begins, and where the bracket opens of what it pushes to it. */
function valuesIn(read) {
  if (read.values) return read.values;
  read.values = new Map();
  const add = (name, how, at) => read.values.set(name, [...(read.values.get(name) || []), { how, at }]);
  for (const { 0: said, 1: name, index } of read.text.matchAll(CONST)) add(name, 'const', index + said.length);
  for (const { 0: said, 1: name, index } of read.text.matchAll(PUSHED)) add(name, 'push', index + said.length - 1);
  return read.values;
}

/** What the name `word` stands for at `from` of a file, as valuesIn gives it: all that is pushed to it, and of its consts the one of the nearest block around that place. */
function valuesOver(read, word, from) {
  const { close, inside } = read;
  const block = ({ at }) => inside[at - 1] ?? -1;
  const given = (valuesIn(read).get(word) || []).filter((one) => one.how === 'push' || !close.has(block(one)) || (block(one) < from && from < close.get(block(one))));
  const near = Math.max(...given.filter(({ how }) => how === 'const').map(block));
  return given.filter((one) => one.how === 'push' || block(one) === near);
}

/** Where the value ends that begins at `from` of a file: at the end of its statement. */
function valueEnd({ text, close }, from) {
  let at = from;
  while (at < text.length && text[at] !== ';' && !(text[at] === '\n' && !/^\s*[.?:]/.test(text.slice(at, at + 80)))) at = (close.get(at) ?? at) + 1;
  return at;
}

/**
 * The rows the expression `[from, to]` of a file gives, each as [from, to] with `keyed`, whether it is an entry of an object:
 * those of each list and object in it, and of each const of the file it names. `names` gets each name it holds, which is looked
 * up once.
 */
function rowsOf(read, [from, to], names) {
  const { text, close } = read;
  const found = [];
  for (let at = from; at < to; at += 1) {
    const end = close.get(at);
    const [word] = /^[A-Za-z_$][\w$]*/.exec(text.slice(at, at + 80)) || [''];
    if (end !== undefined && !(text[at] === '[' && /[\w$)\]]/.test(text[at - 1] || ''))) {
      for (const part of partsOf(read, at)) {
        const spread = text.startsWith('...', part[0]);
        if (spread || text[at] === '(') found.push(...(FUNCTION.test(text.slice(...part)) ? [] : rowsOf(read, [part[0] + (spread ? 3 : 0), part[1]], names)));
        else found.push({ part, keyed: text[at] === '{' });
      }
    }
    if (word !== '' && (text[at - 1] !== '.' || text.slice(at - 3, at) === '...') && !names.has(word)) {
      names.add(word);
      for (const { how, at: value } of valuesOver(read, word, from)) {
        if (how === 'const') found.push(...rowsOf(read, [value, valueEnd(read, value)], names));
        else found.push(...partsOf(read, value).flatMap((part) => (text.startsWith('...', part[0]) ? rowsOf(read, [part[0] + 3, part[1]], names) : [{ part, keyed: false }])));
      }
    }
    at = end ?? at + Math.max(0, word.length - 1);
  }
  return found;
}

/** What stands under `key`, a name or a place, in the row `part` of a file, as [from, to], or null. */
function fieldOf(read, { part, keyed }, key) {
  const { raw, text, close } = read;
  const colon = (each) => /^\s*['"]?[\w$]*\s*['"]?\s*:\s*/.exec(text.slice(...each));
  if (keyed) {
    const [value] = colon(part) || [''];
    const name = /^[\w$]+|^(['"])\s*\1/.exec(text.slice(...part));
    return key === '0' && name ? [part[0], part[0] + name[0].length] : key === '1' ? [part[0] + value.length, part[1]] : null;
  }
  if (close.get(part[0]) !== part[1] - 1) return null;
  const held = partsOf(read, part[0]);
  if (text[part[0]] === '[') return held[Number(key)] || null;
  const one = held.find((each) => new RegExp(`^(['"]?)${escaped(key)}\\1\\s*(?::|$)`).test(raw.slice(...each)));
  return one ? [one[0] + (colon(one) || [''])[0].length, one[1]] : null;
}

/** What the expression `said` gives of a row, where the loop or the function over it `takes` that, each of them for a call: its words, or null. */
function wordsBy(read, row, takes, said) {
  if (Array.isArray(takes)) return partsOf(read, row.part[0]).map((part, index) => wordsBy(read, { part }, takes[index] || '', said)).find((words) => words !== null) ?? null;
  const at = (key) => { const field = fieldOf(read, row, key); return field && (row.keyed && key === '0' ? read.raw.slice(...field).replace(/^['"]|['"]$/g, '') : saidAt(read, field)); };
  if (/^[\w$]+$/.test(takes)) {
    const [, one, key, place] = /^([\w$]+)(?:\.([\w$]+)|\[(\d+)\])?$/.exec(said) || [];
    return one !== takes ? null : key ?? place ? at(key ?? place) : saidAt(read, row.part);
  }
  const names = takes.slice(1, -1).split(',').map((each) => /^\s*([\w$]*)\s*(?::\s*([\w$]+))?/.exec(each));
  const index = names.findIndex(([, key, name]) => (name || key) === said);
  return index < 0 ? null : at(takes[0] === '[' ? String(index) : names[index][1]);
}

/**
 * The title that the call `parts` of a test or a group gets of `row`, or null when the file does not show it or when it is
 * the same for each row. `takes` is what the loop names of one, null for `each`, which fills in the pattern of the call it makes.
 */
function titleBy(read, { parts: [title] }, row, takes) {
  const [said, words] = [read.raw.slice(...title), WORDS.test(read.text.slice(...title))];
  let [sure, asked, next] = [true, false, 0];
  const filled = (words) => { asked = true; sure &&= words !== null; return words; };
  if (words && takes === null) {
    const made = unquoted(said).replace(/%%|%[a-zA-Z#$]|\$[A-Za-z_][\w$]*|\$#/g, (mark) => {
      if (mark === '%%') return '%';
      if (mark[0] === '$') return filled(wordsBy(read, row, 'row', `row.${mark.slice(1)}`));
      const place = next++;
      return filled(wordsBy(read, row, 'row', read.text[row.part[0]] === '[' ? `row[${place}]` : place === 0 ? 'row' : ''));
    });
    return asked && sure ? made : null;
  }
  if (words && !said.includes('${')) return null;
  if (!words) return wordsBy(read, row, takes, said);
  const made = said.slice(1, -1).replace(/\$\{([^{}]*)\}/g, (_, one) => filled(wordsBy(read, row, takes, one.trim())));
  return sure ? made : null;
}

/** The rows of a table written as the template `[from, to]` of a file, each with its line, `part`, and what stands `under` each name of its head. */
function rowsWritten({ raw }, [from, to]) {
  const [head, ...rows] = [...raw.slice(from, to).matchAll(/[^\n]*\S[^\n]*/g)];
  const cells = (row) => row[0].split('|').map((each) => each.trim());
  return rows.map((row) => ({ part: [from + row.index, from + row.index + row[0].length], under: new Map(cells(head).map((name, index) => [name, (/^\$\{\s*([^]*?)\s*\}$/.exec(cells(row)[index]) || [])[1]])) }));
}

/** The title that a table written as a template gives by the pattern `title` to `row`, as rowsWritten gives it, or null. */
function titleWritten({ raw }, { parts: [title] }, { under }) {
  let sure = true;
  const made = unquoted(raw.slice(...title)).replace(/\$([A-Za-z_][\w$]*)/g, (_, name) => {
    const said = under.get(name) || '';
    const words = /^(['"`])([^]*)\1$/.exec(said);
    sure &&= words !== null || /^-?[\w.]+$/.test(said);
    return words ? unquoted(said) : said;
  });
  return sure ? made : null;
}

/** The function of a file whose steps begin at `from`, with its `name` and what it `takes`, or null. */
function functionAt(read, from) {
  const { text, open: opens } = read;
  let at = lastSaid(text, from);
  if (text.slice(at - 1, at + 1) === '=>') at = lastSaid(text, at - 1);
  else if (text[from] !== '{') return null;
  // A type stands between what it takes and its steps.
  const typed = /\)\s*:[^(){};=]*$/.exec(text.slice(Math.max(0, at - 80), at + 1));
  if (typed) at -= typed[0].length - 1;
  const start = opens.get(at) ?? at + 1 - /[\w$]*$/.exec(text.slice(Math.max(0, at - 79), at + 1))[0].length;
  const [, one, two] = NAMES.exec(text.slice(Math.max(0, start - 160), start)) || [];
  const parts = opens.has(at) ? partsOf(read, start) : [[start, at + 1]];
  return one || two ? { name: one || two, takes: parts.map((part) => (TAKEN.exec(text.slice(...part)) || [''])[0]) } : null;
}

/**
 * Each table around the call of a test, as `add` is given it: its `rows`, `takes`, as titleBy reads it, and the calls it stands around
 * so far, the test itself first. `names` gets what those tables name.
 */
function tablesOver(read, test, names, given) {
  const { text, open: opens, inside, calls, tests } = read;
  // More than one test may run over a table.
  const tables = read.tablesIn ??= new Map();
  const calledIn = [];
  const add = (rows, takes) => given(rows, takes, takes === null ? calledIn.slice(-1) : [...calledIn]);
  const rowsIn = (parts) => {
    const key = parts.join();
    if (!tables.has(key)) {
      const named = new Set();
      tables.set(key, { rows: parts.flatMap((part) => rowsOf(read, part, named)), named });
    }
    for (const name of tables.get(key).named) names.add(name);
    return tables.get(key).rows;
  };
  /** Where the call begins whose own bracket is not its first: `test.each(rows)('pays', pay)`. */
  const begins = ({ start, open: bracket, names: own }) => {
    let from = start;
    if (own.length === 0 && text[start] === '`') {
      const open = text.lastIndexOf('`', start - 1);
      from = chainFrom(read, open);
      if (/\.\s*(?:each|for)\s*$/.test(text.slice(from, open))) add(rowsWritten(read, [open + 1, start]), null);
    } else if (own.length === 0 && opens.has(start)) {
      const head = opens.get(start);
      const table = calls.get(head);
      // What stands in brackets behind the head of a loop is no call on that.
      if (HEADED.test(text.slice(Math.max(0, head - 80), head))) return bracket;
      if (!table) return head;
      if (/^(?:each|for)$/.test(table.names[table.names.length - 1])) add(rowsIn(table.parts), null);
      return begins(table);
    }
    return text[lastSaid(text, from)] === '.' ? chainFrom(read, lastSaid(text, from)) : from;
  };
  /** What stands around the place `at`, outward, but for the functions `through` which that came by. */
  const outward = (at, through) => {
    for (let from = at; from > 0;) {
      if (text[from] !== '{') from -= UNUSED.exec(text.slice(Math.max(0, from - 80), from))[0].length;
      const last = lastSaid(text, from);
      const head = text[last] === ')' ? opens.get(last) : undefined;
      const headed = head === undefined ? null : HEADED.exec(text.slice(Math.max(0, head - 80), head));
      const open = inside[from];
      const around = calls.get(open);
      const by = functionAt(read, from);
      if (by && (through.includes(by.name) || calledBy(by, [...through, by.name]))) return;
      if (headed) {
        const [said, takes] = HEAD.exec(text.slice(head + 1, last)) || ['', ''];
        if (headed[0].startsWith('for')) add(rowsIn([[head + 1 + said.length, last]]), takes);
        from = head - headed[0].length;
      } else if (tests.has(open)) {
        calledIn.push(around);
        from = begins(around);
      } else if (around && CALLS_EACH.test(around.names[around.names.length - 1])) {
        const part = around.parts.find(([start, end]) => start <= from && from < end);
        from = overList(around, part ? (TAKES.exec(text.slice(...part)) || [])[1] || '' : '');
      } else from = around ? around.start : open;
    }
  };
  /** Adds the rows of the list that `call` calls a function for each of, which `takes` one, and gives where that list begins. */
  const overList = ({ names: said, open }, takes) => {
    const dot = lastSaid(text, text.lastIndexOf(said[said.length - 1], open));
    const from = chainFrom(read, dot);
    add(rowsIn([[from, dot]]), takes);
    return from;
  };
  /** Adds what the file hands the function `by` that holds the test, and what stands around each place that does, and gives whether one does. */
  const calledBy = ({ name, takes }, through) => {
    let found = false;
    for (const call of calls.values()) {
      const around = calledIn.length;
      if (call.names.length === 1 && call.names[0] === name && text.slice(call.start - 9, call.start) !== 'function ') {
        add([{ part: [call.open, call.end + 1] }], takes);
        outward(call.start, through);
      } else if (CALLS_EACH.test(call.names[call.names.length - 1]) && call.parts.some((part) => text.slice(...part) === name)) outward(overList(call, takes[0] || ''), through);
      else continue;
      found = true;
      calledIn.length = around;
    }
    return found;
  };
  calledIn.push(test);
  outward(begins(test), []);
}

/**
 * The rows the tests of a file run, one for each test over each: `place`, where the row stands, `open`, the bracket of that test, null where
 * none shows, `state`, how it runs, `code`, `title`, the one it gives its test or null, `own`, whether that is one of its literals, and `words`, all of these. With them
 * `names`, what the tables of the file name, and `titled`, by the bracket of a test the titles its rows give it.
 */
function ranRows(read) {
  if (read.ranRows) return read.ranRows;
  const { text, calls, tests, state } = read;
  const [rows, names, titled] = [[], new Set(), new Map()];
  const opens = [...tests.keys()];
  const push = (row, how, title, open = null) => {
    const words = row.under ? [...row.under.values()].flatMap((said) => (/^(['"`])[^]*\1$/.test(said) ? [unquoted(said)] : [])) : literalsAt(read, row.part);
    const code = row.under ? read.raw.slice(...row.part).replace(/\s+/g, '') : bareAt(read, row.part);
    rows.push({ place: row.part[0], open, state: Math.max(state[row.part[0]], how), code, title, own: words.includes(title), words: words.length > 0 ? words.sort().join('\n') : code });
  };
  opens.forEach((open, index) => {
    // A group is run by its tests, but where the file shows none in it.
    if (index + 1 < opens.length && calls.get(opens[index + 1]).start < calls.get(open).end) return;
    const from = rows.length;
    tablesOver(read, calls.get(open), names, (table, takes, over) => {
      for (const row of table) {
        const titles = over.filter(({ parts }) => parts.length > 0).map((call) => (row.under ? titleWritten(read, call, row) : titleBy(read, call, row, takes)));
        push(row, state[open], titles.find((title) => title !== null) ?? null, open);
      }
    });
    if (rows.length > from) titled.set(open, rows.slice(from).map(({ title }) => title));
  });
  for (const { 0: said, 1: name, index } of text.matchAll(HANDED)) {
    if (!names.has(name)) for (const part of partsOf(read, index + said.length)) push({ part }, 0, null);
  }
  read.ranRows = { rows, names, titled };
  return read.ranRows;
}

module.exports = { ranRows };
