'use strict';

/**
 * What the tests of a JS or TS test file do, step by step, and what stands in their way (run-test-went.cjs reads it so).
 *
 * A step is a statement, read into tokens: the calls it makes and the names and values it says, without what only waits for it,
 * hands it back, gives it a name or looks at it (`await`, `return`, `const card =`, `expect(...)`). Each has with it what it waits
 * for inside its test: the head of every block around it, every statement before it that may end the test, and what gives a name
 * that it calls, or that one of those asks for, something there, and it is said in `full` where a name in it has one value. A test has the steps of its body and of the hooks around it, and
 * its gates: all that stands around it and before it in its file but tests, hooks, imports, functions and plain values. What is not
 * known is a gate, and a step with a condition or a function is not sure.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { bodiesIn, bodyOf } = require('./run-test-bodies.cjs');
const { namedIn } = require('./run-test-gone.cjs');
const { FUNCTION, before } = require('./run-test-rows.cjs');
const { NAME, WORD, codeOf, isBlock, namesIn, pairsOf, saidIn, statementsIn, tokensIn, wordsIn } = require('./run-test-tokens.cjs');

/** The `tokens` of a step without those that only wait for it, hand it back or say it is there. */
const bareOf = (tokens) => tokens.filter((token, at) => !/^(?:await|return|void)$/.test(token) && !(token === '!' && /[\w$)\]]$/.test(tokens[at - 1] || '')));
/** What makes it unsure that a statement does all it says. */
const UNSURE = new Set(['=>', 'function', 'if', 'for', 'while', '?', '?.', '??', '&&', '||']);
/** A call that skips the test it stands in or is glad when it fails, what skips or fails the one that calls it, and what may end a test there and then. */
const SKIPPED = /(?:(?<![\w$])skip|[a-z]Skip)\w*\s*(?:\?\.\s*)?\(|(?<![\w$])(?:pending|todo|fixme)\s*\(|(?<![\w$])(?:it|test)\s*\.\s*(?:info\s*\(\s*\)\s*\.\s*)?fail\s*\(/;
const SKIPS = new RegExp(`(?<![\\w$.])throw(?![\\w$])|(?<![\\w$])(?:exit|abort|bail)\\s*\\(|${SKIPPED.source}`);
const LEAVES = /(?<![\w$.])(?:return|break|continue)(?![\w$])/;
/** A name the runner gives. */
const RUNNER = /^(?:[xf]?(?:it|test|describe|context|suite|specify)|(?:before|after)(?:Each|All)?)$/;
/** What a name of the runner is followed by: how it runs a test. */
const MARKS = /^(?:skip|only|todo|fixme|each|skipIf|runIf|fails|failing|concurrent|sequential)$/;
const OF_RUNNER = String.raw`^(?:(?:await|void) )?(?:(?:t|ctx|test) \. )?`;
/** The callee of a test or group that runs what it is given, once. */
const PLAIN = new RegExp(`${OF_RUNNER}(?:it|test|specify|describe|context|suite)$`);
const HOOK = new RegExp(`${OF_RUNNER}(?:before|after)(?:Each|All)?$`);

/**
 * The step that is `tokens`, which waits for `waits` in its test: `key`, what tells it from another, `sure`, whether it does all it says,
 * `awaited`, whether the test waits for it, as it does for no list or object, `said`, the tokens of it, `gives`, those of what it is given
 * to, and what it says, as `saidIn` gives it.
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
  const awaited = tokens.some((token, at) => /^(?:await|return)$/.test(token) && !/^[[{]$/.test(tokens[at + 1] || ''));
  return { key: bareOf(said).join(' '), waits, awaited, sure: !tokens.some((token) => UNSURE.has(token)), said, gives: said === tokens ? [] : tokens.slice(0, given), ...saidIn(said) };
}

/** As much as is judged in one go, in characters read, with `HEAVY` for each thing that a test or a step stands behind: a thousand commits over a whole suite, which takes a minute or two. */
const [MOST, HEAVY] = [25e6, 4];
/**
 * The same where an answer is weighed: that is held against what each test runs as well, with some 120 for each step that is met on a way of its own.
 * An item whose answer is not judged waits for a person, which is worse than three minutes.
 */
const ANSWERED = 40e6;

/** Adds to the `weight` of `load`, and fails where that is more than is judged, or than its own `most`. */
function weigh(load, more) {
  load.weight = (load.weight || 0) + more;
  if (load.weight > (load.most ?? MOST)) throw new RangeError('This is too large to judge.');
}

/** What `tellOf` of `stepsOfFile` tells of the file that `taken` names, asked for once. */
function takeOf({ takes, tellOf }, { spec }) {
  if (!takes.has(spec)) takes.set(spec, tellOf(spec));
  return takes.get(spec);
}

/** Whether what stands at `[from, to]` of a file may end or skip the test it is in, also by a name that skips or throws, `enders`. `own` is what of it no function in it holds. */
const ends = ({ text, enders }, from, to, own = text.slice(from, to)) => LEAVES.test(own) || SKIPS.test(text.slice(from, to)) || (enders.size > 0 && wordsIn(text.slice(from, to)).some((word) => enders.has(word)));

/** The call the statement `[from, to]` of a file ends with, if it does. */
const lastCall = ({ text, open, calls }, from, to) => (text[to - 1] === ')' && open.get(to - 1) > from ? calls.get(open.get(to - 1)) : undefined);

/** The names a step calls by themselves: `opens` of `opens(shop)` and not `sells` of `desk.sells(one)`. */
const calledBy = ({ calls }) => calls.filter(({ name, text }) => text === null || text.startsWith(`${name} `)).map(({ name }) => name);

/** As many tokens as a value may have that is read in the place of its name. */
const LONG = 40;
/** The `tokens` of a step with each name that `given`, or else its file, gives one value as that value. */
const fullOf = (tokens, given, values = new Map()) => tokens.flatMap((token, at) => (tokens[at - 1] !== '.' && tokens[at + 1] !== ':' && (given.has(token) ? given.get(token).value : values.get(token))) || [token]);
/** The value that `tokens`, a statement that gives one name something, gives it, in the tokens of `fullOf`, or null where it is a function or long. */
function valueOf(tokens, given, values) {
  const value = givenBy(tokens).length === 1 && !onlyMakes(tokens) ? fullOf(bareOf(tokens.slice(tokens.indexOf('=') + 1)), given, values) : [];
  return value.length > 0 && value.length <= LONG ? value : null;
}

/** What `statements` give the names of a test, beside what stands around them, `made`: by each name `said`, the text of those that do, with its `tokens`, and its `value`, as `valueOf` gives it, where it gets one. */
function givenIn(read, statements, made) {
  const given = new Map(made);
  for (const part of statements) {
    const head = /^(?:(?:const|let|var|async|function|class)\b|([\w$]+)[\w$\s.]*[-+*/|&?]*=(?![=>]))/.exec(read.text.slice(part[0], part[0] + 80));
    if (!head || (head[1] && !given.has(head[1]))) continue;
    const tokens = tokensIn(read, ...part);
    // `on = true` gives `on` that as well.
    const own = head[1] ? [head[1]] : givenBy(tokens);
    for (const name of own) {
      given.set(name, head[1] ? { said: `${given.get(name).said} ; ${tokens.join(' ')}`, tokens: [...given.get(name).tokens, ...tokens], value: null } : { said: tokens.join(' '), tokens, value: valueOf(tokens, given, read.values) });
    }
  }
  return given;
}

/** The text of `tokens` that a step waits for, then what gives the names in it something in the test, and those in turn, but what the test is handed and the names it gives itself. */
function askedBy(tokens, given) {
  const own = givenBy(tokens);
  const all = new Map([[tokens.join(' '), tokens]]);
  for (const [, said] of all) for (const name of given.size > 0 ? namesIn(codeOf(said)) : []) if (given.has(name) && !given.get(name).handed && !own.includes(name)) all.set(given.get(name).said, given.get(name).tokens);
  return [...all.keys()];
}

/** The steps of `[from, to]` of a file, each with what it waits for beside `waits`, those of a test within it left out. `made` holds what the test around it gives its names, as `givenIn` does. */
function stepsIn(read, from, to, waits = [], found = [], made = new Map()) {
  const { text, close, tests } = read;
  const statements = statementsIn(read, from, to);
  const given = givenIn(read, statements, made);
  let before = waits;
  for (const [start, end] of statements) {
    const call = lastCall(read, start, end);
    if (call && tests.has(call.open) && tests.get(call.open).own) continue;
    let [said, at, own, last] = [[], start, '', start];
    for (let open = text.indexOf('{', start); open >= 0 && open < end; open = text.indexOf('{', open + 1)) {
      if (!close.has(open) || !isBlock(text, open)) continue;
      said = said.concat(tokensIn(read, at, open + 1));
      stepsIn(read, open + 1, close.get(open), [...before, ...askedBy(said, given)], found, given);
      // What a function in it hands back ends that function alone.
      if (/(?:=>|(?<![\w$.])function(?: ?\*)?[\w$ ]*\([^()]*\))\s*$/.test(text.slice(start, open))) [own, last] = [own + text.slice(last, open), close.get(open)];
      open = close.get(open);
      at = open;
    }
    said = said.concat(tokensIn(read, at, end));
    // A name that gets no value yet is no step, nor is what says no word or value.
    const step = Object.assign(stepOf(said, before), { from: start });
    step.waits = [...before, ...(step.sure ? [] : askedBy(said, given).slice(1)), ...calledBy(step).flatMap((name) => (given.has(name) ? [given.get(name).said] : []))];
    step.mean = (tokens) => fullOf(tokens, given, read.values);
    step.full = step.mean(bareOf(step.said)).join(' ');
    weigh(read, step.waits.length * HEAVY);
    if (step.tokens.size > 0 && (!/^(?:let|var)$/.test(said[0]) || said.includes('='))) found.push(step);
    if (ends(read, start, end, own + text.slice(last, end))) before = [...before, ...askedBy(tokensIn(read, start, end), given)];
  }
  return found;
}

/** The one value that each const of the statements `parts` of a file gives its name, as `valueOf` gives it. */
function valuesOf(parts) {
  const values = new Map();
  for (const { tokens, names, taken } of parts) if (tokens[0] === 'const' && names.length === 1 && !taken) values.set(names[0], valueOf(tokens, new Map(), values));
  return values;
}

/** The steps of the function, or of what stands in its place, at `[from, to]` of a file. */
function stepsOfPart(read, part) {
  const [from, to] = bodyOf(read, part);
  if (!FUNCTION.test(read.text.slice(...part))) {
    const step = stepOf(tokensIn(read, from, to), []);
    // A name in the place of a function is called.
    return [{ ...step, from, full: fullOf(bareOf(step.said), new Map(), read.values).join(' '), ...(step.calls.length > 0 ? {} : { calls: [...step.names].slice(-1).map((name) => ({ name, text: null })) }) }];
  }
  const given = new Map(tokensIn(read, part[0], from).filter((token) => NAME.test(token) && !WORD.test(token)).map((name) => [name, { said: `${name} it is given`, tokens: [], value: null, handed: true }]));
  if (read.text[from] === '{') return stepsIn(read, from + 1, to - 1, [], [], given);
  const steps = stepsIn(read, from, to, [], [], given);
  // What stands behind an arrow is handed back, and may be waited for.
  return steps.map((step, at) => (at === steps.length - 1 ? { ...step, handed: !/^\(?\s*[[{]/.test(read.text.slice(from, to)) } : step));
}

/** What an import or a require, as `tokens`, takes: `spec`, from where, `locals`, the names it gives here, `aliases`, those with the name they have there, and `wholes`, those that stand for all of it or for its default. Null for any other statement. */
function takenBy(tokens) {
  const bare = /^'/.test(tokens[1] || '');
  const from = bare ? 0 : tokens.lastIndexOf('from');
  const last = tokens.length - 1;
  const required = /^(?:require|import)$/.test(tokens[last - 3]) && tokens[last - 2] === '(' && tokens[last] === ')' && /^'/.test(tokens[last - 1]);
  const given = tokens.indexOf('=');
  const imports = /^(?:import|export)$/.test(tokens[0]) && /^'/.test(tokens[from + 1] || '');
  if (!imports && !(required && (tokens.length === 4 || (/^(?:const|let|var)$/.test(tokens[0]) && tokens.slice(given + 1, last - 3).every((token) => token === 'await'))))) return null;
  const names = imports ? tokens.slice(1, Math.max(1, from)) : tokens.slice(1, Math.max(1, given));
  const taken = { spec: tokens[imports ? from + 1 : last - 1].slice(1, -1), locals: [], aliases: [], wholes: [] };
  const [open, end] = [names.indexOf('{'), names.lastIndexOf('}')];
  for (let at = 0; at < names.length; at += 1) {
    if (!NAME.test(names[at]) || /^(?:as|type)$/.test(names[at])) continue;
    if (/^(?:as|:)$/.test(names[at + 1] || '') && NAME.test(names[at + 2] || '')) {
      taken.aliases.push([names[at + 2], names[at]]);
      at += 2;
    }
    taken.locals.push(names[at]);
    if (at < open || at > end) taken.wholes.push(names[at]);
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
  let [tokens, at] = inner.reduce(([said, last], { call: { start, end } }) => (start < last ? [said, last] : [[...said, ...tokensIn(read, last, start)], end + 1]), [[], from]);
  tokens = tokens.concat(tokensIn(read, at, to));
  const key = tokens.join(' ');
  if (call && HOOK.test(callee)) return { from, to, key, tokens, names: [], gate: null, hook: call.parts.flatMap((part) => stepsOfPart(read, part)), may: ends(read, from, to) };
  const ofRunner = (names) => names.some((name) => RUNNER.test(name));
  const part = { from, to, key, tokens, taken: takenBy(tokens), names: givenBy(tokens), gate: null };
  // A plain value given to a name, or a word to the engine, `'use strict'`.
  const plain = () => (part.names.length > 0 || tokens.length === 1) && saidIn(tokens).calls.length === 0 && !tokens.some((token) => UNSURE.has(token) || RUNNER.test(token));
  if (part.taken) part.gate = !ofRunner(part.taken.locals) && !takeOf(read, part.taken).hooks ? null : `${part.taken.aliases.length > 0 ? key : `from ${part.taken.spec}`}${takeOf(read, part.taken).now}`;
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
    weigh(read, gates.length * HEAVY);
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

/** The statements of a file, or of the block whose brace is at `bracket`, that give or take something where `only` says so: each with its `tokens`, those as its `key`, what it takes, `taken`, and the `names` it gives something. */
const statementsOf = (read, bracket = -1, only = /(?:)/) => statementsIn(read, bracket + 1, bracket < 0 ? read.text.length : read.close.get(bracket)).filter(([from]) => only.test(read.text.slice(from, from + 9)))
  .map(([from, to]) => ({ from, to, tokens: tokensIn(read, from, to) })).map((part) => ({ ...part, key: part.tokens.join(' '), taken: takenBy(part.tokens), names: givenBy(part.tokens) }));

/** The names of a file that skip or fail the test which calls them: what it or a group makes that does, takes of a file that may, or makes of one that skips. */
function endersOf(read) {
  const { text, inside } = read;
  const around = new Set([-1]);
  for (const { call } of namedIn(read).all) for (let at = inside[call.open]; !around.has(at); at = inside[at]) around.add(at);
  const makers = [...around].flatMap((at) => statementsOf(read, at, /^(?:const|let|var|async|function|class|export|import)\b/)).map(({ from, to, taken, names }) => {
    const said = taken ? '' : text.slice(from, to);
    return { names: taken ? taken.locals : names, skips: taken ? takeOf(read, taken).skips : SKIPPED.test(said), ends: SKIPS.test(said), words: wordsIn(said) };
  });
  const skipping = new Set();
  for (let size = -1; size !== skipping.size;) {
    size = skipping.size;
    for (const { names, skips, words } of makers) if (skips || words.some((word) => skipping.has(word))) names.forEach((name) => skipping.add(name));
  }
  return new Set([...skipping, ...makers.filter(({ ends }) => ends).flatMap(({ names }) => names)]);
}

/** Gives of a list of gates each with what the names in it are given among the `parts` of its file, and those in turn: another value may be another way. */
function meantBy(read, parts) {
  const [given, held] = [new Map(), new Map()];
  const add = (name, said) => given.set(name, [...(given.get(name) || []), said]);
  for (const { key, names, taken } of parts) {
    for (const name of taken ? [] : names) add(name, key);
    const own = new Map(taken ? taken.aliases : []);
    for (const local of taken ? taken.locals : []) add(local, `${own.has(local) ? `${own.get(local)} as ` : ''}${local} from ${taken.spec}${takeOf(read, taken).now}`);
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
 * its title and its body, `gates`, `hooks` and `steps`, and `made`, whether no function shows in its place, `parts`, all else, as `partOf` gives it,
 * and `weight`, how much that was to read.
 * `tellOf` tells of what the file takes from a path: `skips`, whether that may skip a test, `hooks`, whether it may do so to any test
 * there, and `now`, a word where it is not what it was.
 */
function stepsOfFile(read, tellOf = () => ({ skips: false, hooks: false, now: '' })) {
  if (read.stepped && [...read.takes].every(([spec, told]) => JSON.stringify(told) === JSON.stringify(tellOf(spec)))) return read.stepped;
  Object.assign(read, { takes: new Map(), tellOf, blocks: new Map(), weight: read.raw.length });
  read.enders = endersOf(read);
  read.values = valuesOf(statementsOf(read, -1, /^const\b/));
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
      head: { ...stepOf(tokensIn(read, part.call === call ? part.from : call.start, call.open).filter((token) => !RUNNER.test(token) && !MARKS.test(token)).concat(more), []), from: call.start },
    });
  }
  const parts = [...blocks].flatMap((block) => block.parts.filter(({ call }) => !call));
  const meant = meantBy(read, parts);
  const waiting = (steps) => steps.map((step) => (step.waits.length > 0 ? { ...step, waits: meant(step.waits) } : step));
  read.stepped = { tests: tests.map((one) => ({ ...one, gates: meant(one.gates), hooks: waiting(one.hooks), steps: waiting(one.steps) })), parts, weight: read.weight };
  return read.stepped;
}

module.exports = { ANSWERED, SKIPPED, SKIPS, UNSURE, bareOf, calledBy, statementsOf, stepsIn, stepsOfFile, valuesOf, weigh };
