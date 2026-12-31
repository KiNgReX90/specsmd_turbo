'use strict';

/**
 * Where the names lead that a step of a test or of a function says, in a state of the files of an item (run-test-under.cjs and run-test-done.cjs).
 *
 * A name leads to what its own file gives it, or to what another file gives it that it is taken of by an import, and so on from there. One that no
 * file on that way gives leads nowhere: a suite says `click`, `wait` and `text` in each of its files, and those are not the same ones. Of what
 * stands for a whole file, `how` of `import * as how`, a field leads to the name it has there, and all of that file is what `how` by itself may be.
 * What a class or an object does in a method is done where something calls a method by that name.
 *
 * `desk.dutch(1)` on what a runner hands a test tells of no file. It may be what a file makes by that name which the item changed, or of which
 * something is taken: that is `far`, and proves nothing.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { labelsIn } = require('./run-test-signs.cjs');
const { groupBy, held, heldIn } = require('./run-test-states.cjs');
const { counts } = require('./run-test-steps.cjs');
const { NAME, WORD, codeOf, looksIn, pairsOf, tokensIn } = require('./run-test-tokens.cjs');
const { walkOver } = require('./run-test-walk.cjs');

const NONE = [];
/** A path to a file as a step names it, `await import('./helpers')`. */
const SPEC = /^'(?:\.{1,2}|[@~#$]\w*)\//;
const LITERAL = /^['`/\d]/;
const DOT = /^\??\.$/;
/** Whether the token at `at` is a field of what stands before it, and no name that is spread, `...desk`. */
const isField = (tokens, at) => DOT.test(tokens[at - 1] || '') && tokens[at - 2] !== '.';
/** The tokens of a text of tokens. */
const tokensOf = (text) => text.match(/'[^']*'|`[^`]*`|\S+/g) || NONE;
/** Whether the token at `at` is the key of an option, `{ exact: true }`, or the flags of a pattern, `/kilo/i`: neither stands for a value. */
const labels = (tokens, at) => (tokens[at + 1] === ':' && /^[{,]$/.test(tokens[at - 1] || '')) || (/^[a-z]+$/.test(tokens[at]) && /^\/.+\/$/.test(tokens[at - 1] || ''));
/** The names among `tokens` that stand for something: none only looks at a value, is a field or a key, or is a word of a loop. */
const namesOf = (tokens) => {
  const looks = looksIn(tokens, pairsOf(tokens));
  return tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && !looks.has(at) && !isField(tokens, at) && !labels(tokens, at));
};
/** The place of the bracket that each of `tokens` stands in, or -1. */
const holdersOf = (tokens, pairs) => {
  const around = [-1];
  return tokens.map((token, at) => {
    if (pairs.get(at) < at) around.pop();
    const holder = around[around.length - 1];
    if (pairs.get(at) > at) around.push(at);
    return holder;
  });
};
/** The names that a step takes apart from a thing, `const { land } = cart` and `({ cart }) => {`: each is a field of that. */
const apartIn = (tokens) => {
  if (!tokens.includes('{')) return NONE;
  const pairs = pairsOf(tokens);
  const holders = holdersOf(tokens, pairs);
  const isApart = (open) => tokens[open] === '{' && (tokens[pairs.get(open) + 1] === '=' || (tokens[open - 1] === ':' && isApart(holders[open]))
    || (tokens[holders[open]] === '(' && tokens[pairs.get(holders[open]) + 1] === '=>'));
  return tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && /^[{,]$/.test(tokens[at - 1] || '') && isApart(holders[at]));
};

const starts = new Map();
/** The path of a file itself, and that of what its process was started with, each as it is written. */
const [OWN, FIRST] = [/^(?:import \. meta \. (?:url|filename)|__filename|module)$/, /^(?:require \. main(?: \??\. filename)?|process \. argv \[ 1 \])$/];
/** A side of a comparison without what only writes a path another way, `pathToFileURL(resolve(process.argv[1] || '')).href`. What gives a part of it, `dirname`, or tells of it stays. */
const pathIn = (side) => side.replace(/^`file:\/\/\$\{process\.argv\[1\]\}`$/, 'process . argv [ 1 ]').replace(/ (?:\|\||\?\?) '[^']*'|(?<=\]) !(?= |$)/g, '')
  .replace(/(?:new )?(?:[\w$]+ \. )*(?:resolve|normalize|realpathSync|fileURLToPath|pathToFileURL|URL) \( /g, '').replace(/ \)(?: \. (?:href|pathname))?/g, '');
/** The words by which a call asks it, those that say what it asks, and what may stand beside them. */
const [ASKS, TELLS, BESIDE] = [/^(?:is|was|es|ran|runs?|started|invoked|executed|called)$/, /^(?:main|cli|direct(?:ly)?|entry(?:point)?|started|invoked|executed)$/,
  /^(?:running|launched|being|as|the|a|this|self|itself|point|module|script|file|program|command|line)$/];
/** Whether a call that is given the path of its file asks it, by each word of its name: `startedAsCli(import.meta.url)` and `isMain(import.meta)` do, `mainOf`, `isDirectory` and `isImportedByMain` do not. */
const asksBy = (text) => {
  const words = (/^(?:[\w$]+ \. )*([\w$]+) \( import \. meta(?: \. (?:url|filename))?(?: , process \. argv(?: \[ 1 \])?)? \)$/.exec(text)?.[1].match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g) || NONE).map((word) => word.toLowerCase());
  return ASKS.test(words[0]) && words.some((word) => TELLS.test(word)) && words.every((word) => [ASKS, TELLS, BESIDE].some((some) => some.test(word)));
};
/** Whether a condition `text` holds only where its file is started by itself: it asks that by its name, or holds the path of the file beside that of what was started. */
const asksStart = (text) => {
  const [one, two, ...more] = text.split(/ ={2,3} /).map(pathIn);
  return text === 'import . meta . main' || asksBy(text) || (more.length === 0 && two !== undefined && ((OWN.test(one) && FIRST.test(two)) || (FIRST.test(one) && OWN.test(two))));
};
/** Whether `text` is an `if` that holds only where its file is started by itself, `if (require.main === module) {`: what takes the file does nothing of what stands in it. */
const isStarted = (text) => held(starts, text, () => {
  const tokens = tokensOf(text);
  if (tokens[0] !== 'if' || tokens[1] !== '(' || tokens.includes('else')) return false;
  const [pairs, parts] = [pairsOf(tokens), [[]]];
  for (let at = 2; at < (pairs.get(1) ?? tokens.length); at += 1) {
    if (/^(?:\|\||\?\??|=>|,)$/.test(tokens[at])) return false;
    const to = Math.max(at, pairs.get(at) ?? at);
    if (tokens[at] === '&&') parts.push([]); else parts[parts.length - 1].push(...tokens.slice(at, to + 1));
    at = to;
  }
  // A line that begins with a bracket or a loop is read as one with the block before it, `if (require.main === module) { }` and then `(async () => {`: it stands in none of that.
  const first = (pairs.get(1) ?? tokens.length) + 1;
  for (let at = first; at < tokens.length && !(/^[([{]$/.test(tokens[at]) && !pairs.has(at)); at = Math.max(at, pairs.get(at) ?? at) + 1) {
    if ((tokens[at] === '{' && !/^(?:catch|finally)$/.test(tokens[pairs.get(at) + 1] ?? 'finally')) || (tokens[at] === 'while' && at > first)) return false;
  }
  return parts.some((part) => asksStart(part.join(' ')));
});

/** What a step gives the names of its file or test, `names`, by a statement or by itself, and the `tokens` that say what. */
const givenBy = ({ said, gives }) => {
  const tokens = gives.length > 0 ? [...gives, '=', ...said] : said;
  const pairs = pairsOf(tokens);
  let at = 0;
  while (at < tokens.length && tokens[at] !== '=') at = (pairs.get(at) > at ? pairs.get(at) : at) + 1;
  const names = tokens.slice(0, at).filter((token) => NAME.test(token) && !WORD.test(token));
  return at < tokens.length && (names.length === 1 || /^(?:export|const|let|var)$/.test(tokens[0])) ? { names, tokens: tokens.slice(at + 1) } : { names: NONE, tokens: NONE };
};
const givers = new WeakMap();
/** What the steps give each name, by that. */
const givenAmong = (steps) => held(givers, steps, () => {
  const by = new Map();
  for (const given of steps.map(givenBy)) for (const name of new Set(given.names)) held(by, name, () => []).push(given);
  return by;
});
/** What gives each value of a list or an object, or a test each row of its table, and changes none. */
const LISTS = /^(?:forEach|entries|values|keys|Object|each|it|test|describe)$/;
/** A value that a list gives, as a text and as a number: `Number('10')`. */
const eitherWay = (token) => (/^\d[\d.]*$/.test(token) ? [token, `'${token}'`] : /^'\d[\d.]*'$/.test(token) ? [token, token.slice(1, -1)] : [token]);

/** What a step says that leads to other code: `names`, each with the `fields` it says of it and whether it says it `alone`, by itself, `fields`, all that it says of anything, and `specs`, each path to a file in it with the names it takes of that, or null for all of it. */
const leads = new WeakMap();
const leadsOf = (step) => held(leads, step, () => leadsIn(step.said, step.gives || NONE));
function leadsIn(tokens, gives = NONE, found = { names: new Map(), fields: new Set(), specs: [] }) {
  for (const name of apartIn(tokens)) found.fields.add(name);
  tokens.forEach((token, at) => {
    const last = tokens[at - 1] || '';
    if (SPEC.test(token)) found.specs.push({ spec: token.slice(1, -1), ...takenIn(gives.length > 0 ? [...gives, '=', ...tokens] : tokens, gives.length > 0 ? gives.length + 1 + at : at) });
    if (token[0] === '`') {
      const hole = codeOf([token]).replace(/(['"])(.*?)\1/g, (text) => text.replace(/[^'"]/g, ' '));
      leadsIn(tokensIn({ raw: hole, text: hole }, 0, hole.length), NONE, found);
    }
    if (last === '[' && /^'[\w$]+'$/.test(token) && tokens[at + 1] === ']') found.fields.add(token.slice(1, -1));
    // A text may be read as code further on, `run('waits(1)')`.
    if (/^['`]/.test(token)) for (const [, name] of token.matchAll(/([\w$]+)\s*\(/g)) found.fields.add(name);
    if (!NAME.test(token) || WORD.test(token)) return;
    if (isField(tokens, at)) found.fields.add(token);
    else if (!labels(tokens, at)) {
      const own = held(found.names, token, () => ({ fields: new Set(), alone: false }));
      const next = tokens[at + 1] || '';
      if (DOT.test(next)) own.fields.add(tokens[at + 2]);
      else if (next === '[' && /^'[\w$]+'$/.test(tokens[at + 2] || '') && tokens[at + 3] === ']') own.fields.add(tokens[at + 2].slice(1, -1));
      else own.alone = true;
    }
  });
  return found;
}
/** What a step takes of the file whose path stands at `at` of `tokens`: `names`, or null for all of it, and `local`, the one name that is given all of it: `(await import('./desk')).land()`, `const { land } = require('./desk')`. */
function takenIn(tokens, at) {
  let end = at + 1;
  while (tokens[end] === ')') end += 1;
  if (DOT.test(tokens[end] || '') && tokens[end + 1] !== 'then') return { names: [tokens[end + 1]] };
  // `const { till = 1, land } = `: a pattern ends where its bracket does.
  const given = tokens[1] === '{' ? pairsOf(tokens).get(1) + 1 : tokens.indexOf('=');
  if (given < 0 || given > at || !/^(?:const|let|var)$/.test(tokens[0])) return { names: null };
  if (tokens[1] !== '{') return { names: null, ...(given === 2 && { local: tokens[1] }) };
  const inner = tokens.slice(2, given - 1);
  return { names: inner.includes('.') ? null : inner.filter((token, index) => NAME.test(token) && inner[index - 1] !== ':') };
}

const opened = new Map();
/**
 * The name of the function that the text of a head opens, `land ( page ) {`, `land : async ( ) => {` and `const land = function ( ) {`, '' for one with no name of
 * its own, `later ( ( ) => {`, or null where it opens none: a condition, a loop, `try {` and a class.
 */
const opensOf = (text) => held(opened, text, () => (text.endsWith('{') ? nameOfHead(tokensOf(text)) : null));
function nameOfHead(tokens) {
  const pairs = pairsOf(tokens);
  let at = tokens.length - 2;
  const arrow = tokens[at] === '=>';
  if (arrow) at -= 1;
  // `( page ) : Promise < void > {`
  if (tokens[at] !== ')') {
    let type = at;
    while (type >= 0 && /^(?:[\w$]+|[<>[\]|&,.]|'.*')$/.test(tokens[type])) type -= 1;
    if (tokens[type] === ':' && tokens[type - 1] === ')') at = type - 1;
    else if (!arrow) return null;
  }
  let first = tokens[at] === ')' ? pairs.get(at) : at;
  if (arrow) {
    if (tokens[first - 1] === 'async') first -= 1;
  } else {
    const callee = tokens[first - 1] || '';
    if (/^(?:if|for|while|switch|catch|with|await)$/.test(callee)) return null;
    if (/^(?:function|\*)$/.test(callee)) {
      first -= callee === '*' ? 2 : 1;
      if (tokens[first - 1] === 'async') first -= 1;
    } else {
      // `later(function done() {`: what is handed to a call is run by that.
      const own = tokens[first - 2] === '*' ? first - 3 : first - 2;
      return NAME.test(callee) && !(tokens[own] === 'function' && /^[(,]$/.test(tokens[tokens[own - 1] === 'async' ? own - 2 : own - 1] || '')) ? callee : '';
    }
  }
  // What it is given to: `land = `, `land : Type = ` and `land : `.
  if (tokens[first - 1] === ':') return /^(?:[\w$]+|'.*')$/.test(tokens[first - 2] || '') ? tokens[first - 2].replace(/'/g, '') : '';
  if (tokens[first - 1] !== '=') return '';
  // `exports.land = ` and `module.exports = `.
  if (tokens[first - 3] === '.') return tokens[first - 2] === 'exports' ? '' : tokens[first - 2];
  const given = tokens.slice(0, first - 1);
  return given.slice(0, given.includes(':') ? given.indexOf(':') : given.length).filter((token) => NAME.test(token)).pop() || '';
}
/** The functions that a step stands in, by their names, but `own`, that by which it was asked for: its head and what it waits for tell. What makes an object runs its constructor. */
const insideOf = (step, own) => [...(step.head ? [step.head] : NONE), ...step.waits].map(opensOf).filter((name) => name && name !== own?.replace(/^exports /, '') && name !== 'constructor');

/** What a function begins with that something is given. */
const MADE = /^(?:async )?(?:function |\( .*=>|[\w$]+ =>)/;
/** What stands before a name that a file hands on by itself, `exports.land = () => {}`, where that is followed. */
const HANDED = 'exports ';
const GLOBAL = '(?:globalThis|global|window|self)(?: as [\\w$ .<>]+)?';
/** `globalThis.dutch = `, `Object.assign(globalThis, { `, and a name that is said as a text: `Object.defineProperty(globalThis, 'dutch'`, `stubGlobal('dutch'`. */
const [GIVEN, ASSIGNED, NAMED] = [`(?<!\\. )${GLOBAL}(?: \\))? (?:\\. |\\[ ')([\\w$]+)(?:' \\])? = `, `assign \\( ${GLOBAL}(?: \\))? , \\{ `, `(?:defineProperty \\( ${GLOBAL} ,|stubGlobal \\() '([\\w$]+)'`].map((text) => new RegExp(text, 'g'));
/** The names that a step leaves for every file, whatever it gives them. */
const leftIn = ({ said, gives }) => {
  const text = (gives.length > 0 ? [...gives, '=', ...said] : said).join(' ');
  const given = [...text.matchAll(ASSIGNED)].flatMap(({ 0: head, index }) => {
    const tokens = tokensOf(text.slice(index + head.length - 2));
    const holders = holdersOf(tokens, pairsOf(tokens));
    return tokens.filter((token, at) => holders[at] === 0 && NAME.test(token) && /^[{,]$/.test(tokens[at - 1]));
  });
  return [...given, ...[GIVEN, NAMED].flatMap((pattern) => [...text.matchAll(pattern)].map(([, name]) => name))];
};
/** The commands that a step gives a runner, by a text: `Cypress.Commands.add('land', () => {})`. */
const COMMANDS = /(?:Commands \. (?:add|overwrite|addQuery)|addCommand) \( '([\w$]+)'/g;
/** The names that a step gives what goes by a name already, each with that: `{ land }`, `land: sail`, `this.land = sail`. */
const againIn = (tokens) => {
  const holders = holdersOf(tokens, pairsOf(tokens));
  return tokens.flatMap((token, at) => {
    const [last, next, own, end] = [at - 1, at + 1, at + 2, at + 3].map((each) => tokens[each] || '');
    if (!NAME.test(token) || WORD.test(token)) return NONE;
    if (/^[{,]$/.test(last) && /^[,}]$/.test(next)) return tokens[holders[at]] === '{' ? [[token, token]] : NONE;
    return /^[:=]$/.test(next) && NAME.test(own) && !WORD.test(own) && /^[,;})]?$/.test(end) ? [[token, own]] : NONE;
  });
};
/** The names by which a step makes a function that are no names of its file: a method and a field. */
const madeIn = ({ said: tokens }) => {
  const pairs = pairsOf(tokens);
  return [...[...tokens.join(' ').matchAll(COMMANDS)].map(([, name]) => name), ...tokens.filter((token, at) => {
    // `land<T>(page) {`, `land: Step = async () => {}` and `cart: [async () => {}, { auto: true }]`.
    const next = tokens[at + 1];
    // `exports.land = () => {}` is a name that the file hands on.
    if (tokens[at - 2] === 'exports') return false;
    if (/^[(<]$/.test(next || '')) return /^[{:]$/.test(tokens[pairs.get(next === '<' ? tokens.indexOf('(', at) : at + 1) + 1] || '');
    const typed = next === ':' && tokens[at + 3] === '=' ? at + 4 : at + 2;
    const from = tokens[typed] === 'async' || tokens[typed] === '[' ? typed + (tokens[typed + 1] === 'async' ? 2 : 1) : typed;
    return /^[:=]$/.test(next || '') && (/^(?:function|\()$/.test(tokens[from] || '') || tokens[from + 1] === '=>');
  })];
};

/** Follows names over the `states` of the files of an item, of which `near` hold code beside its test files. What is followed adds to `files` and `steps` of `load`. */
function followedOver(states, near) {
  const { load, ownAt, takesAt, wholesAt, filesBy } = states;
  const [doors, edges, makers, taken, handed, sources, handing, read, asked] = [...Array.from({ length: 7 }, () => new Map()), new Set(), new WeakMap()];
  const gives = (state, file, name) => ownAt(state, file).has(name) || (name !== '' && takesAt(state, file).has(name));
  /** What a file does by itself to hand on `name`, `exports.land = () => {}`: that has no name in it. */
  const handsOn = (state, file) => heldIn(handed, state, file, () => groupBy(ownAt(state, file).get('') || NONE, (step) => /^(?:module \. )?exports \. ([\w$]+) = /.exec(`${(step.gives || NONE).join(' ')} = ${step.key}`.replace(/^ = /, ''))?.[1] ?? /^(?:module \. )?exports \. ([\w$]+) = /.exec(step.waits[0])?.[1]));
  const handedAt = (state, file, name) => handsOn(state, file).get(name) || NONE;
  /** The steps of what `file` gives `name`: what is followed is counted each time, since that is what an answer costs. */
  const stepsAt = (state, file, name) => {
    const steps = name.startsWith(HANDED) ? handedAt(state, file, name.slice(HANDED.length)) : ownAt(state, file).get(name) || NONE;
    read.add(file);
    Object.assign(load, { files: read.size, steps: (load.steps || 0) + steps.length });
    return steps;
  };
  /** What a file does by itself where something is taken of it, and not what that hands on. */
  const runsAt = (state, file) => (ownAt(state, file).get('') || NONE).filter((step) => ![`${(step.gives || NONE).join(' ')} ${step.key}`.trim(), step.waits[0] || ''].some((text) => /^(?:export |module \. exports |exports \. )/.test(text)));
  const takenOf = (state, file, name) => (takesAt(state, file).get(name) || NONE).flatMap(({ spec, own }) => filesBy(spec, file).map((other) => ({ other, own })));
  /** The files that a file hands on as they are: `export * from './desk'` and `module.exports = { ...require('./desk') }`. */
  const doorsOf = (state, file) => heldIn(doors, state, file, () => [...new Set([...takenOf(state, file, '').map(({ other }) => other), ...(ownAt(state, file).get('') || NONE).flatMap((step) => {
    const { names, specs } = leadsOf(step);
    return [...specs.filter((one) => one.names === null).flatMap(({ spec }) => filesBy(spec, file)),
      ...[...names].filter(([name, { alone }]) => alone && wholesAt(state, file).has(name)).flatMap(([name]) => takenOf(state, file, name).map(({ other }) => other))];
  })])]);
  /** What gives `name` of `file`, each a file and the name it has there: that file, or those it hands on. */
  const sourcesOf = (state, file, name) => held(heldIn(sources, state, file, () => new Map()), name, () => sourcesIn(state, file, name, new Set()));
  /** The same without the files that were `seen` on the way, so what this gives for a file on it is a part, and is not kept. */
  const sourcesIn = (state, file, name, seen) => {
    if (seen.has(file)) return NONE;
    seen.add(file);
    counts(load, 1);
    if (gives(state, file, name)) return [[file, name]];
    if (handedAt(state, file, name).length > 0) return [[file, `${HANDED}${name}`]];
    return name === 'default' ? defaultOf(state, file) : doorsOf(state, file).flatMap((other) => sourcesIn(state, other, name, seen));
  };
  /** Every name that a file gives, or one of those it hands on, in turn. */
  const namesOn = (state, file) => heldIn(handing, state, file, () => {
    const files = new Set([file]);
    for (const one of files) for (const other of doorsOf(state, one)) files.add(other);
    return new Set(['default', ...[...files].flatMap((one) => [ownAt, takesAt, handsOn].flatMap((at) => [...at(state, one).keys()]))]);
  });
  /** What gives each of `fields` where `file` is taken as a whole. They only grow in number, in a set or a map, and each is asked once. */
  const allAsked = (state, file, fields) => {
    const one = heldIn(held(asked, fields, () => new Map()), state, file, () => ({ found: [], many: 0, names: fields.keys() }));
    if (one.many < fields.size) counts(load, fields.size - one.many);
    for (; one.many < fields.size; one.many += 1) {
      const name = one.names.next().value;
      if (namesOn(state, file).has(name)) one.found.push(...sourcesOf(state, file, name));
    }
    return one.found;
  };
  /** All that a file gives, and those it hands on. */
  const allOf = (state, file, seen = new Set()) => {
    if (seen.has(file)) return NONE;
    seen.add(file);
    counts(load, 1);
    return [...new Set(['', ...ownAt(state, file).keys(), ...takesAt(state, file).keys()])].map((name) => [file, name]).concat(doorsOf(state, file).flatMap((other) => allOf(state, other, seen)));
  };
  /** What a file gives by default: what it does by itself, and what says so in its head. */
  const defaultOf = (state, file) => (/\.(?:svelte|vue|astro)$/.test(file) ? allOf(state, file)
    : [[file, ''], ...(takesAt(state, file).has('default') ? [[file, 'default']] : NONE), ...[...ownAt(state, file)].filter(([, steps]) => steps.some(({ head = '', key }) => /^export default /.test(head) || /^export default /.test(key))).map(([name]) => [file, name])]);
  /** What a name of `file` leads to, said with its `fields` and `alone`. */
  const targetsOf = (state, file, name, { fields, alone }) => {
    const found = ownAt(state, file).has(name) ? [[file, name]] : [];
    for (const { other, own } of takenOf(state, file, name)) {
      const whole = wholesAt(state, file).has(name);
      const there = whole ? allAsked(state, other, fields) : sourcesOf(state, other, own);
      found.push(...there);
      if (whole && alone) found.push(...(sourcesOf(state, other, own).length > 0 ? sourcesOf(state, other, own) : allOf(state, other)));
      // What does not show who gives it may be any of what the file does by itself.
      if (there.length === 0) found.push(...(whole ? defaultOf(state, other) : [[other, '']]));
    }
    return found;
  };
  /** What a name by which `file` takes others as a whole leads to with all the `fields` that are said of it. */
  const wholeTo = (state, file, name, fields) => (fields.size === 0 ? NONE : targetsOf(state, file, name, { fields, alone: false }));
  /**
   * Counts by the names that are `said`, a map that only grows, for a name that a file takes of others: that count is another than before where what a name
   * by which a file takes others as a whole leads to may be more by now, its own or that of one that was asked for before. What is handed on by its name
   * alone, `export { pages } from './pages'`, may be such a name there.
   */
  const newsOver = (state, said) => {
    const [given, names] = [new Set(), said.keys()];
    let [news, many] = [0, 0];
    return (file, name) => {
      for (const { other } of wholesAt(state, file).has(name) ? takenOf(state, file, name) : NONE) {
        const own = namesOn(state, other);
        if (!given.has(own)) news += 1;
        given.add(own);
      }
      for (; many < said.size; many += 1) {
        const each = names.next().value;
        if ([...given].some((some) => some.has(each))) news += 1;
      }
      return news;
    };
  };
  /** All that a step of `file` leads to, `beside` those of its test or function, each a file and a name there. A call that `made` tells of leads nowhere, nor does a path that is `out`. */
  const leadsTo = (state, file, step, beside = NONE, made = null, out = null) => {
    const find = () => {
      const { names, specs } = leadsOf(step);
      const own = [...names].filter(([name]) => !made || !step.calls.some((call) => call.name === name) || step.calls.some((call) => call.name === name && (call.text === null || !made(call.text))));
      return [...own.flatMap(([name, how]) => targetsOf(state, file, name, how)), ...specs.filter(({ spec }) => !out?.(spec)).flatMap(({ spec, names: some, local }) => {
        // `const how = await import('./desk')` is each field that the steps beside it say of `how`.
        const said = local === undefined ? NONE : beside.filter((each) => each !== step).map((each) => leadsOf(each).names.get(local)).filter(Boolean);
        const only = some ?? (said.length > 0 && said.every(({ alone }) => !alone) ? said.flatMap(({ fields }) => [...fields]) : null);
        return filesBy(spec, file).flatMap((other) => (only === null ? allOf(state, other) : only.flatMap((name) => { const there = sourcesOf(state, other, name); return there.length > 0 ? there : [[other, '']]; })));
      })];
    };
    return made || out ? find() : held(heldIn(edges, state, file, () => new Map()), step, find);
  };

  /** What a file makes of the runner's own names, or takes of a file of the tree: `test` of `base.extend({ cart: async ({ page }, use) => {` hands `cart` to a test that says it. */
  const runnersOf = (state, file) => ['test', 'it', 'specify', 'expect'].filter((name) => gives(state, file, name)).flatMap((name) => targetsOf(state, file, name, { fields: NONE, alone: true }));

  /** Whether a name of a file is that of a function or a class, or one that it takes of another. */
  const isMade = (state, file, name) => takesAt(state, file).has(name) || (ownAt(state, file).get(name) || NONE).some(({ head = '', key }) => MADE.test(key) || opensOf(head) !== null || /^(?:(?:export|default|async) )*(?:function|class) /.test(head || key));
  /** The names of a file whose steps make a function by another, by that: a method or a field, or for `all` what it leaves for every file. */
  const makersOf = (state, file, all) => heldIn(makers, `${state} ${all}`, file, () => {
    const by = new Map();
    // What a file hands on goes by the name it has there: `module.exports = { land }` makes no field of it.
    const again = (step) => (/^(?:export \{|module \. exports = \{)/.test(step.key) ? NONE : againIn(step.said).filter(([, own]) => isMade(state, file, own)).map(([name]) => name));
    for (const [maker, steps] of ownAt(state, file)) for (const name of new Set(steps.flatMap((step) => (all ? leftIn(step) : [...madeIn(step), ...again(step)])))) if (name !== maker) held(by, name, () => []).push(maker);
    return by;
  });
  const takenBy = (state, file) => heldIn(taken, state, file, () => [...takesAt(state, file).values()].flat().flatMap(({ spec }) => filesBy(spec, file)));
  /** What may give a step of `file` what it calls on a thing that shows no file, or by a name that no file gives: each file the item changed, or that this one takes something of. */
  const mayLeadTo = (state, file, step) => {
    const { names, fields } = leadsOf(step);
    const free = [...names.keys()].filter((name) => !gives(state, file, name));
    const files = new Set([file, ...near, ...takenBy(state, file)]);
    counts(load, files.size * (fields.size + free.length));
    return [...files].flatMap((other) => [[fields, false], [free, true]]
      .flatMap(([some, all]) => ((by) => [...some].flatMap((name) => (by.get(name) || NONE).map((maker) => [other, maker])))(makersOf(state, other, all))));
  };

  /**
   * Follows a name in a state to its values, as a step of `file` says it behind the `heads` of its loops and `beside` the other steps of its
   * test or function: puts the values it may have, those of a whole list, in `found`, and gives whether each of them shows.
   */
  const valuesOf = (state, file, name, heads, beside, found, seen = new Set()) => {
    const key = `${file}\n${name}`;
    if (seen.has(key)) return true;
    seen.add(key);
    const given = (steps) => givenAmong(steps).get(name) || NONE;
    const by = [...heads.filter((text) => labelsIn(text).includes(name)).map((text) => ({ names: labelsIn(text), tokens: tokensOf(text) })), ...given(beside)];
    const all = by.length > 0 ? by : given(ownAt(state, file).get(name) || NONE);
    const told = all.map(({ names, tokens }) => {
      found.push(...tokens.filter((token) => LITERAL.test(token)));
      return namesOf(tokens).filter((each) => !names.includes(each) && !LISTS.test(each)).map((each) => valuesOf(state, file, each, heads, beside, found, seen)).every(Boolean)
        && !tokens.some((token, at) => token === '(' && NAME.test(tokens[at - 1] || '') && !WORD.test(tokens[at - 1]) && !LISTS.test(tokens[at - 1]));
    });
    const away = all.length > 0 ? NONE : takenOf(state, file, name).map(({ other, own }) => valuesOf(state, other, own, NONE, NONE, found, seen));
    return told.length + away.length > 0 && [...told, ...away].every(Boolean);
  };
  /** The tokens of the one value that a name of `file` has there, `beside` the steps that may give it that, or null. */
  const valueAt = (state, file, name, beside = NONE) => {
    const own = [beside, ownAt(state, file).get(name) || NONE].map((steps) => givenAmong(steps).get(name) || NONE).find((some) => some.length > 0);
    if (own) return own.length === 1 && own[0].names.length === 1 ? own[0].tokens : null;
    const away = takenOf(state, file, name);
    return away.length === 1 && ownAt(state, away[0].other).has(away[0].own) ? valueAt(state, away[0].other, away[0].own) : null;
  };
  const walk = walkOver(states, { defaultOf, insideOf, isStarted, leadsOf, leadsTo, madeIn, mayLeadTo, namesOn, runnersOf, runsAt, sourcesOf, stepsAt, takenOf });
  return { leadsTo, newsOver, runnersOf, runsAt, stepsAt, walk, wholeTo, valueAt, valuesOf };
}

module.exports = { LITERAL, eitherWay, followedOver, insideOf, labels, leadsOf, madeIn, nameOfHead, namesOf, opensOf, tokensOf };
