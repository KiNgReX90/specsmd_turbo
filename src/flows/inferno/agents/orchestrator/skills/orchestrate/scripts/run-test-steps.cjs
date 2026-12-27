'use strict';

/**
 * What the tests of a JS or TS test file do, step by step, and what stands in their way (run-test-went.cjs reads it so).
 *
 * A step is a statement, read into tokens: the calls it makes and the names and values it says, without what only waits for it,
 * hands it back, gives it a name or looks at it (`await`, `return`, `const card =`, `expect(...)`). Each has with it what it waits
 * for inside its test: the head of every block around it, every statement before it that may end the test, and what gives a name
 * that it calls something there. A test has the steps of its body and of the hooks around it, and its gates: all that stands around
 * it and before it in its file but tests, hooks, imports, functions and plain values. What is not known is a gate, and a step with
 * a condition or a function is not sure.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { bodiesIn, bodyOf } = require('./run-test-bodies.cjs');
const { namedIn } = require('./run-test-gone.cjs');
const { FUNCTION, before } = require('./run-test-rows.cjs');

const TOKEN = /(['"`])\s*\1|\/\s+\/|[\w$]+|=>|[=!]==?|&&|\|\||\?\?|\?\.|[<>]=|\S/g;
const NAME = /^[A-Za-z_$][\w$]*$/;
/** A word of the language, which names nothing. */
const WORD = /^(?:const|let|var|function|async|await|return|if|else|for|while|do|switch|case|default|break|continue|new|typeof|instanceof|in|of|void|delete|throw|try|catch|finally|class|extends|this|super|null|undefined|true|false|as|satisfies|type|interface|import|from|export|yield|static)$/;
/** What looks at a value and does nothing: with what is called on it, it is no word of a step. */
const LOOKS = /^(?:expect|assert|should|expectTypeOf|assertType)$/;
/** What only waits for the function it is given, or for the call before it. */
const WAITS = /^(?:act|waitFor|then)$/;
/** What makes it unsure that a statement does all it says. */
const UNSURE = new Set(['=>', 'function', 'if', 'for', 'while', '?', '?.', '??', '&&', '||']);
/** A call that skips the test it stands in, what skips or fails the one that calls it, and what may end a test there and then. */
const SKIPPED = /(?:(?<![\w$])skip|[a-z]Skip)\w*\s*\(|(?<![\w$])(?:pending|todo|fixme)\s*\(/;
const SKIPS = new RegExp(`(?<![\\w$.])throw(?![\\w$])|(?<![\\w$])(?:exit|abort|bail)\\s*\\(|${SKIPPED.source}`);
const ENDS = new RegExp(`(?<![\\w$.])(?:return|break|continue)(?![\\w$])|${SKIPS.source}`);
/** A name the runner gives. */
const RUNNER = /^(?:[xf]?(?:it|test|describe|context|suite|specify)|(?:before|after)(?:Each|All)?)$/;
/** What a name of the runner is followed by: how it runs a test. */
const MARKS = /^(?:skip|only|todo|fixme|each|skipIf|runIf|fails|failing|concurrent|sequential)$/;
const OF_RUNNER = String.raw`^(?:(?:await|void) )?(?:(?:t|ctx|test) \. )?`;
/** The callee of a test or group that runs what it is given, once. */
const PLAIN = new RegExp(`${OF_RUNNER}(?:it|test|specify|describe|context|suite)$`);
const HOOK = new RegExp(`${OF_RUNNER}(?:before|after)(?:Each|All)?$`);
/** What a line begins with that goes on, and what one ends with. */
const GOES_ON = /^(?:[.,)\]}?:&|=+\-*/%<>([`]|(?:else|catch|finally|while|instanceof|in|of|as|satisfies)(?![\w$]))/;
const OPEN_END = /(?:[([{,.=:?&|+\-*/%<>!~^]|(?<![\w$.])(?:else|do|await|new|typeof|void|delete|const|let|var|function|export|default|import|from|extends|instanceof|in|of))$/;
const HEAD = /(?<![\w$.])(?:if|for|for\s+await|while|with)\s*$/;
const SPACE = /\s*/y;

/** Where what stands at `at` or behind it begins. */
function nextAt(text, at) {
  SPACE.lastIndex = at;
  SPACE.exec(text);
  return SPACE.lastIndex;
}

/** Whether the brace at `at` opens a block of statements, and no object, class or type. */
function isBlock(text, at) {
  let last = at - 1;
  while (last >= 0 && /\s/.test(text[last])) last -= 1;
  const lead = text.slice(Math.max(0, last - 120), last + 1);
  return last < 0 || /(?:=>|[);{}]|(?<![\w$.])(?:else|try|finally|do))$/.test(lead) || /\)\s*:\s*[\w$][\w$<>[\]|&,.\s'"]*$/.test(lead);
}

/** The statements of `[from, to]` of a file, each as [from, to] without the spaces and semicolons around it. */
function statementsIn({ text, close, open }, from, to) {
  const found = [];
  let [start, last] = [-1, -1];
  const end = () => {
    if (start >= 0) found.push([start, last]);
    start = -1;
  };
  /** Whether the statement that says something up to `last` ends with the line that ends at `at`. */
  const lineEnds = (at) => {
    const next = nextAt(text, at);
    if (GOES_ON.test(text.slice(next, next + 12)) || OPEN_END.test(text.slice(Math.max(0, last - 12), last))) return false;
    const head = text[last - 1] === ')' ? open.get(last - 1) : undefined;
    return head === undefined || !HEAD.test(text.slice(Math.max(0, head - 20), head));
  };
  for (let at = from; at < to; at += 1) {
    const sign = text[at];
    if (sign === ';') end();
    else if (/\s/.test(sign)) {
      if (sign === '\n' && start >= 0 && lineEnds(at)) end();
    } else {
      if (start < 0) start = at;
      const block = sign === '{' && isBlock(text, at);
      if (close.has(at)) at = close.get(at);
      last = at + 1;
      if (block && !GOES_ON.test(text.slice(nextAt(text, last), nextAt(text, last) + 12))) end();
    }
  }
  end();
  return found;
}

/** The tokens of `[from, to]` of a file: each literal in one kind of quotes, a template with a hole in it in its own, and no last comma. */
function tokensIn({ raw, text }, from, to) {
  const found = [];
  for (const { 0: held, 1: quote, index } of text.slice(from, to).matchAll(TOKEN)) {
    const said = quote || (held[0] === '/' && held.length > 1) ? raw.slice(from + index, from + index + held.length) : held;
    if (/^[)\]}]$/.test(held) && found[found.length - 1] === ',') found.pop();
    found.push(!quote ? said : quote === '`' && said.includes('${') ? said : `'${said.slice(1, -1).replace(/\\(['"`])/g, '$1')}'`);
  }
  return found;
}

/** The other half of each bracket among `tokens`, by its place. */
function pairsOf(tokens) {
  const [pairs, open] = [new Map(), []];
  tokens.forEach((token, at) => {
    if (/^[([{]$/.test(token)) open.push(at);
    else if (/^[)\]}]$/.test(token) && open.length > 0) {
      pairs.set(at, open[open.length - 1]);
      pairs.set(open.pop(), at);
    }
  });
  return pairs;
}

/** Where the types behind the name at `at` end, `<Card>`, or `at` where none show. */
function typesTo(tokens, at) {
  let depth = 0;
  for (let to = at; to < tokens.length; to += 1) {
    if (tokens[to] === '<') depth += 1;
    else if (tokens[to] === '>') depth -= 1;
    if (depth === 0) return to + (to > at || tokens[at] === '<' ? 1 : 0);
  }
  return at;
}

/** Where the arguments of the call by the name at `at` open, a literal behind it as well, or undefined where it is no call. */
function argsAt(tokens, at) {
  let next = at + 1;
  if (/^(?:!|\?\.)$/.test(tokens[next]) && /^[(<]$/.test(tokens[next + 1] || '')) next += 1;
  if (tokens[next] === '<') next = typesTo(tokens, next);
  return tokens[next] === '(' || /^['`]/.test(tokens[next] || '') ? next : undefined;
}

/** What the call by the name at `at`, whose arguments end at `end`, says from the first name of its chain, or null where that does not show. */
function chainOf(tokens, pairs, at, end) {
  let from = at;
  while (tokens[from - 1] === '.' || tokens[from - 1] === '?.') {
    from -= 2;
    if (tokens[from] === '!') from -= 1;
    while (/^[)\]]$/.test(tokens[from])) from = pairs.get(from) - (/^[\w$)\]]+$/.test(tokens[pairs.get(from) - 1] || '') ? 1 : 0);
    if (!NAME.test(tokens[from] || '')) return null;
  }
  return tokens.slice(from, end + 1).join(' ');
}

/** The names among `tokens` that only look at a value, or wait for one, by their place. */
function looksIn(tokens, pairs) {
  const found = new Set();
  tokens.forEach((token, at) => {
    if (WAITS.test(token)) found.add(at);
    if (!LOOKS.test(token)) return;
    found.add(at);
    for (let next = at + 1; next < tokens.length;) {
      if (tokens[next] === '<' && typesTo(tokens, next) > next) next = typesTo(tokens, next);
      else if (tokens[next] === '(') next = pairs.get(next) + 1;
      else if (/^\??\.$/.test(tokens[next]) && NAME.test(tokens[next + 1] || '')) {
        found.add(next + 1);
        next += 2;
      } else break;
    }
  });
  return found;
}

/** Whether the call by a name whose arguments open at `open` is no call but a function of that name: `dutch(land: number): Promise<void> {`. */
function isMade(tokens, pairs, at, open) {
  const end = tokens[open] === '(' ? pairs.get(open) : undefined;
  if (end === undefined) return false;
  let next = end + 1;
  if (tokens[next] === ':') do next += 1; while (/^(?:[\w$]+|[<>[\]|&,.]|'.*')$/.test(tokens[next] || ''));
  return tokens[next] === '{' && next !== end + 2;
}

/**
 * What `tokens` say: `calls`, each with its `name` and `text`, its whole chain up to its last bracket or null, `names`, all other
 * words, and `tokens`, the words, numbers and literals, all without what only looks at a value.
 */
function saidIn(tokens) {
  const pairs = pairsOf(tokens);
  const looks = looksIn(tokens, pairs);
  const said = { calls: [], names: new Set(), tokens: new Set() };
  tokens.forEach((token, at) => {
    if (/^['`]/.test(token) || /^\d/.test(token)) said.tokens.add(token);
    // What a template holds in its holes is not told from its words.
    if (token[0] === '`') for (const name of wordsIn(token)) said.calls.push({ name, text: null });
    // `desk['pays'](one)`
    if (token === '(' && /^[)\]]$/.test(tokens[at - 1])) for (const name of tokens.slice(pairs.get(at - 1), at).flatMap(wordsIn)) said.calls.push({ name, text: null });
    if (/^'[A-Za-z_$][\w$]*'$/.test(token)) said.names.add(token.slice(1, -1));
    if (!NAME.test(token) || WORD.test(token) || looks.has(at)) return;
    const open = argsAt(tokens, at);
    if (open !== undefined && isMade(tokens, pairs, at, open)) return;
    said.tokens.add(token);
    if (open === undefined) said.names.add(token);
    else said.calls.push({ name: token, text: tokens[open] !== '(' ? null : chainOf(tokens, pairs, at, pairs.get(open)) });
  });
  return said;
}

/**
 * The step that is `tokens`, which waits for `waits` in its test: `key`, what tells it from another, `sure`, whether it does all it says,
 * and what it says, as `saidIn` gives it.
 */
function stepOf(tokens, waits) {
  const pairs = pairsOf(tokens);
  let given = -1;
  for (let at = 0; at < tokens.length && given < 0; at += 1) {
    if (tokens[at] === '=') given = at;
    else if (/^[([{]$/.test(tokens[at])) at = pairs.get(at) ?? tokens.length;
  }
  // The name a call is given to is no part of it: `const card: Card = pays()` is `pays()`.
  const value = tokens.slice(given + 1);
  const said = saidIn(value).calls.length > 0 && !tokens.slice(0, given).includes('(') ? value : tokens;
  const bare = said.filter((token, at) => !/^(?:await|return|void)$/.test(token) && !(token === '!' && /[\w$)\]]$/.test(said[at - 1] || '')));
  return { key: bare.join(' '), waits, sure: !tokens.some((token) => UNSURE.has(token)), ...saidIn(said) };
}

/** Whether what stands at `[from, to]` of a file may end or skip the test it is in, also by a name that skips or throws, `enders`. */
const ends = ({ text, enders }, from, to) => ENDS.test(text.slice(from, to)) || (enders.size > 0 && wordsIn(text.slice(from, to)).some((word) => enders.has(word)));

/** The call the statement `[from, to]` of a file ends with, if it does. */
const lastCall = ({ text, open, calls }, from, to) => (text[to - 1] === ')' && open.get(to - 1) > from ? calls.get(open.get(to - 1)) : undefined);

/** The names a step calls by themselves: `opens` of `opens(shop)` and not `sells` of `desk.sells(one)`. */
const calledBy = ({ calls }) => calls.filter(({ name, text }) => text === null || text.startsWith(`${name} `)).map(({ name }) => name);

/** The steps of `[from, to]` of a file, each with what it waits for beside `waits`, those of a test within it left out. `made` holds what gives a name a value in the test around it, which a call of that name waits for. */
function stepsIn(read, from, to, waits = [], found = [], made = new Map()) {
  const { text, close, tests } = read;
  const statements = statementsIn(read, from, to);
  const given = new Map(made);
  for (const part of statements) {
    if (!/^(?:const|let|var|async|function|class)\b/.test(text.slice(part[0], part[0] + 9))) continue;
    const tokens = tokensIn(read, ...part);
    for (const name of givenBy(tokens)) given.set(name, tokens.join(' '));
  }
  let before = waits;
  for (const [start, end] of statements) {
    const call = lastCall(read, start, end);
    if (call && tests.has(call.open) && tests.get(call.open).own) continue;
    const said = [];
    let at = start;
    for (let open = text.indexOf('{', start); open >= 0 && open < end; open = text.indexOf('{', open + 1)) {
      if (!close.has(open) || !isBlock(text, open)) continue;
      said.push(...tokensIn(read, at, open + 1));
      stepsIn(read, open + 1, close.get(open), [...before, said.join(' ')], found, given);
      open = close.get(open);
      at = open;
    }
    said.push(...tokensIn(read, at, end));
    // A name that gets no value yet is no step, nor is what says no word or value.
    const step = stepOf(said, before);
    step.waits = [...before, ...calledBy(step).flatMap((name) => given.get(name) ?? [])];
    if (step.tokens.size > 0 && (!/^(?:let|var)$/.test(said[0]) || said.includes('='))) found.push(step);
    if (ends(read, start, end)) before = [...before, tokensIn(read, start, end).join(' ')];
  }
  return found;
}

/** The steps of the function, or of what stands in its place, at `[from, to]` of a file. */
function stepsOfPart(read, part) {
  const [from, to] = bodyOf(read, part);
  if (!FUNCTION.test(read.text.slice(...part))) {
    const step = stepOf(tokensIn(read, from, to), []);
    // A name in the place of a function is called.
    return [step.calls.length > 0 ? step : { ...step, calls: [...step.names].slice(-1).map((name) => ({ name, text: null })) }];
  }
  const given = new Map(tokensIn(read, part[0], from).filter((token) => NAME.test(token) && !WORD.test(token)).map((name) => [name, `${name} it is given`]));
  return read.text[from] === '{' ? stepsIn(read, from + 1, to - 1, [], [], given) : stepsIn(read, from, to, [], [], given);
}

/** What an import or a require, as `tokens`, takes: `spec`, from where, `locals`, the names it gives here, and `aliases`, those with the name they have there. Null for any other statement. */
function takenBy(tokens) {
  const bare = /^'/.test(tokens[1] || '');
  const from = bare ? 0 : tokens.lastIndexOf('from');
  const last = tokens.length - 1;
  const required = /^(?:require|import)$/.test(tokens[last - 3]) && tokens[last - 2] === '(' && tokens[last] === ')' && /^'/.test(tokens[last - 1]);
  const given = tokens.indexOf('=');
  const imports = /^(?:import|export)$/.test(tokens[0]) && /^'/.test(tokens[from + 1] || '');
  if (!imports && !(required && (tokens.length === 4 || (/^(?:const|let|var)$/.test(tokens[0]) && tokens.slice(given + 1, last - 3).every((token) => token === 'await'))))) return null;
  const names = imports ? tokens.slice(1, Math.max(1, from)) : tokens.slice(1, Math.max(1, given));
  const taken = { spec: tokens[imports ? from + 1 : last - 1].slice(1, -1), locals: [], aliases: [] };
  for (let at = 0; at < names.length; at += 1) {
    if (!NAME.test(names[at]) || /^(?:as|type)$/.test(names[at])) continue;
    if (/^(?:as|:)$/.test(names[at + 1] || '') && NAME.test(names[at + 2] || '')) {
      taken.aliases.push([names[at + 2], names[at]]);
      at += 2;
    }
    taken.locals.push(names[at]);
  }
  return taken;
}

/** Where the function that opens at `at` of `tokens` ends, that of an arrow at the next comma, or -1 where none does that runs when it is called. */
function functionTo(tokens, at) {
  const pairs = pairsOf(tokens);
  /** The place behind what stands at a place, a bracket with all in it. */
  const behind = (from) => (pairs.get(from) > from ? pairs.get(from) : from) + 1;
  const until = (from, sign) => {
    let to = from;
    while (to < tokens.length && tokens[to] !== sign) to = behind(to);
    return to;
  };
  const first = tokens[at] === 'async' ? at + 1 : at;
  if (tokens[first] === 'function') return tokens[first + 1] === '*' ? -1 : behind(until(first, '{'));
  const next = behind(first);
  const arrow = tokens[next] === ':' ? until(next, '=>') : next;
  return tokens[arrow] === '=>' ? until(arrow, ',') : -1;
}

/** Whether the statement `tokens` gives a name a function, a class or a type and does nothing itself. */
function onlyMakes(tokens) {
  const said = tokens.slice(tokens.findIndex((token) => !/^(?:export|default|async|declare|abstract)$/.test(token)));
  return /^(?:function|class|type|interface)$/.test(said[0]) || functionTo(said, said.indexOf('=') + 1) === said.length;
}

/** The names the statement `tokens` gives something, none where it gives none. */
function givenBy(tokens) {
  const at = tokens.findIndex((token) => /^(?:const|let|var|function|class|type|interface|enum)$/.test(token));
  if (at < 0 || !tokens.slice(0, at).every((token) => /^(?:export|default|async|declare|abstract)$/.test(token))) return [];
  const next = tokens[at + 1] === '*' ? at + 2 : at + 1;
  if (!/^[{[]$/.test(tokens[next] || '')) return NAME.test(tokens[next] || '') ? [tokens[next]] : [];
  return tokens.slice(next, pairsOf(tokens).get(next)).filter((token) => NAME.test(token));
}

/**
 * One statement of a block as it bears on the tests behind it: `call`, that of a test or a group, `hook`, the steps of a hook, or neither,
 * then with `tokens`, `taken`, as `takenBy` gives it, and `names`, those it gives something, and `gate`, what stands in the way there, or null.
 */
function partOf(read, [from, to]) {
  const { tests } = read;
  const call = lastCall(read, from, to);
  const callee = call && tokensIn(read, from, call.open).join(' ');
  if (call && tests.has(call.open)) return { from, to, call, gate: ends(read, from, call.open) ? callee : null };
  // The tests in it are read by themselves.
  const { all, starts } = namedIn(read);
  const inner = all.slice(before(starts, from), before(starts, to));
  const [tokens, at] = inner.reduce(([said, last], { call: { start, end } }) => (start < last ? [said, last] : [[...said, ...tokensIn(read, last, start)], end + 1]), [[], from]);
  tokens.push(...tokensIn(read, at, to));
  const key = tokens.join(' ');
  if (call && HOOK.test(callee)) return { from, to, key, tokens, names: [], gate: null, hook: call.parts.flatMap((part) => stepsOfPart(read, part)), may: ends(read, from, to) };
  const ofRunner = (names) => names.some((name) => RUNNER.test(name));
  const part = { from, to, key, tokens, taken: takenBy(tokens), names: givenBy(tokens), gate: null };
  // A plain value given to a name, or a word to the engine, `'use strict'`.
  const plain = () => (part.names.length > 0 || tokens.length === 1) && saidIn(tokens).calls.length === 0 && !tokens.some((token) => UNSURE.has(token) || RUNNER.test(token));
  if (part.taken) part.gate = !ofRunner(part.taken.locals) && !read.takes.get(part.taken.spec).hooks ? null : `${part.taken.aliases.length > 0 ? key : `from ${part.taken.spec}`}${read.takes.get(part.taken.spec).now}`;
  else if (ofRunner(part.names) || !(onlyMakes(tokens) || plain())) part.gate = key;
  return part;
}

/** The block of a file whose brace is at `bracket`, the file itself for -1: its `parts`, as `partOf` gives them, and `gates`, by the place of a part, with `hooks`, all that stand around that. */
function blockAt(read, bracket) {
  if (read.blocks.has(bracket)) return read.blocks.get(bracket);
  const { text, close } = read;
  const block = { parts: statementsIn(read, bracket + 1, bracket < 0 ? text.length : close.get(bracket)).map((part) => partOf(read, part)), gates: [], hooks: [] };
  read.blocks.set(bracket, block);
  let [gates, inTest] = [[], false];
  if (bracket >= 0) {
    const { block: out, index } = placeOf(read, bracket);
    const part = out.parts[index];
    const own = part.call && part.call.parts.some(([from, to]) => FUNCTION.test(text.slice(from, to)) && bodyOf(read, [from, to])[0] === bracket);
    inTest = Boolean(own) && !namedIn(read).all.some(({ call, group }) => group && call.open === part.call.open);
    gates = [...out.gates[index], ...(own ? extrasOf(read, part) : [tokensIn(read, part.from, bracket + 1).join(' ')])];
    block.hooks.push(...out.hooks);
  }
  for (const { hook, may, key } of block.parts) {
    if (!hook) continue;
    block.hooks.push(...hook);
    if (may || hook.some(({ sure, waits }) => !sure || waits.length > 0)) gates = [...gates, key];
  }
  for (const part of block.parts) {
    block.gates.push(gates);
    // What a test does before one that stands in it are steps, and no gates but where they may end it.
    if (inTest && part.key !== undefined ? ends(read, part.from, part.to) : part.gate !== null) gates = [...gates, part.gate ?? part.key];
  }
  return block;
}

/** Where a place of a file stands: the `block` around it and the `index` of its part there. */
function placeOf(read, at) {
  const { text, inside } = read;
  let bracket = inside[at];
  while (bracket >= 0 && !(text[bracket] === '{' && isBlock(text, bracket))) bracket = inside[bracket];
  const block = blockAt(read, bracket);
  return { block, index: before(block.parts.map(({ from }) => from), at + 1) - 1 };
}

/** What of the call of a test or group, a part of a block, is more than its name, its title and one function: each is a gate. */
function extrasOf(read, { from, call }) {
  const callee = tokensIn(read, from, call.open).join(' ');
  const more = call.parts.map((part) => [FUNCTION.test(read.text.slice(...part)) && !/^\{/.test(read.text.slice(...part)), tokensIn(read, ...part), part]);
  // A number behind it is the time it gets. Where no function shows, what it runs is the last.
  const said = more.filter(([, tokens]) => !/^\d+$/.test(tokens.join(' ')));
  const runs = said.find(([made]) => made) || said[said.length - 1];
  const [made, tokens, part] = runs;
  // `OFF ? undefined : () => {`
  const by = made && functionTo(tokens, 0) !== tokens.length ? [tokensIn(read, part[0], bodyOf(read, part)[0]).join(' ')] : [];
  return [...(PLAIN.test(callee) ? [] : [`${callee} (`]), ...said.slice(1).filter((each) => each !== runs).map(([, each]) => each.join(' ')), ...by];
}

/** The statements of a file, each with its `tokens`, those as its `key`, what it takes, `taken`, and the `names` it gives something. */
const statementsOf = (read) => statementsIn(read, 0, read.text.length).map(([from, to]) => ({ from, to, tokens: tokensIn(read, from, to) }))
  .map((part) => ({ ...part, key: part.tokens.join(' '), taken: takenBy(part.tokens), names: givenBy(part.tokens) }));

/** The names in a text, whatever they stand in. */
const wordsIn = (text) => [...new Set(text.match(/(?<![\w$])(?:[A-Za-z_]|\$(?=\w))[\w$]*/g))];

/** Gives of a list of gates each with what the names in it are given among the `parts` of its file, and those in turn: another value may be another way. */
function meantBy(parts, takes) {
  const [given, held] = [new Map(), new Map()];
  const add = (name, said) => given.set(name, [...(given.get(name) || []), said]);
  for (const { key, names, taken } of parts) {
    for (const name of names) add(name, key);
    for (const local of taken ? taken.locals : []) add(local, `${local} from ${taken.spec}${takes.get(taken.spec).now}`);
  }
  const meant = (gate) => {
    if (!held.has(gate)) held.set(gate, wordsIn(gate).flatMap((word) => given.get(word) || []));
    return held.get(gate);
  };
  return (gates) => {
    const all = new Set(gates);
    for (const gate of all) for (const said of meant(gate)) all.add(said);
    return [...all];
  };
}

/**
 * What a file `read` (run-test-calls.cjs) holds: `tests`, each test with its `title`, `path`, `state`, `open`, `head`, what its call says beside
 * its title and its body, `gates`, `hooks` and `steps`, and `made`, whether no function shows in its place, and `parts`, all else, as `partOf` gives it.
 * `takeOf` tells of what the file takes from a path: `skips`, whether that may skip a test, `hooks`, whether it may do so to any test
 * there, and `now`, a word where it is not what it was.
 */
function stepsOfFile(read, takeOf = () => ({ skips: false, hooks: false, now: '' })) {
  read.statements ??= statementsOf(read);
  const takes = new Map(read.statements.filter(({ taken }) => taken).map(({ taken: { spec } }) => [spec, takeOf(spec)]));
  const told = JSON.stringify([...takes]);
  if (read.stepped && read.stepped.told === told) return read.stepped;
  const enders = read.statements.filter(({ from, to, taken }) => (taken ? takes.get(taken.spec).skips : SKIPS.test(read.text.slice(from, to)))).flatMap(({ taken, names }) => (taken ? taken.locals : names));
  Object.assign(read, { takes, enders: new Set(enders), blocks: new Map() });
  const { all } = namedIn(read);
  const bodies = new Map();
  for (const { open, from, to, made } of bodiesIn(read)) bodies.set(open, [...(bodies.get(open) || []), { part: [from, to], made }]);
  const [tests, blocks] = [[], new Set([blockAt(read, -1)])];
  for (const { call, title, path, group } of all) {
    const { block, index } = placeOf(read, call.open);
    const part = block.parts[index];
    blocks.add(block);
    const held = bodies.get(call.open) || [];
    if (group && held.length > 0 && held.every(({ part: [from, to], made }) => !made && read.text[bodyOf(read, [from, to])[0]] === '{')) {
      for (const one of held) blocks.add(blockAt(read, bodyOf(read, one.part)[0]));
      continue;
    }
    const extras = part.call === call ? extrasOf(read, part) : [`${tokensIn(read, part.from, call.open).join(' ')} ( ${tokensIn(read, call.end + 1, Math.max(call.end + 1, part.to)).join(' ')}`];
    const more = call.parts.slice(1).filter(([from, to]) => !held.some(({ part: body }) => body[0] === from && body[1] === to)).flatMap((each) => tokensIn(read, ...each));
    tests.push({
      title, path, state: read.state[call.open], open: call.open, made: held.length === 0 || held.some(({ made }) => made), hooks: block.hooks,
      gates: extras.length > 0 ? [...block.gates[index], ...extras] : block.gates[index], steps: held.flatMap((one) => stepsOfPart(read, one.part)),
      head: stepOf(tokensIn(read, part.call === call ? part.from : call.start, call.open).filter((token) => !RUNNER.test(token) && !MARKS.test(token)).concat(more), []),
    });
  }
  const parts = [...blocks].flatMap((block) => block.parts.filter(({ call }) => !call));
  const meant = meantBy(parts, takes);
  const waiting = (steps) => steps.map((step) => (step.waits.length > 0 ? { ...step, waits: meant(step.waits) } : step));
  read.stepped = { told, tests: tests.map((one) => ({ ...one, gates: meant(one.gates), hooks: waiting(one.hooks), steps: waiting(one.steps) })), parts };
  return read.stepped;
}

module.exports = { SKIPPED, saidIn, statementsOf, stepsIn, stepsOfFile, wordsIn };
