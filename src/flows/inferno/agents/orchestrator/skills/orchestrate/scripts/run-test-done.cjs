'use strict';

/**
 * What a test does in a state of the files of an item, itself and through the functions it surely calls (run-test-lost.cjs, run-test-under.cjs):
 * each step with the values it is given there, and all that it stands behind on the way.
 *
 * `opens(desk, 'Till')` does what `opens` does with that desk and that text, so `finds(page, what)` in it is `finds(desk, 'Till')`. What stands in a
 * loop or a table that is written out is done once for each row, with the values of that. What a function holds that nothing calls is not done.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { bind, paramsOf, rowsOf } = require('./run-test-behind.cjs');
const { LITERAL, insideOf, labels, leadsOf, opensOf, tokensOf } = require('./run-test-followed.cjs');
const { partsIn } = require('./run-test-often.cjs');
const { labelsIn } = require('./run-test-signs.cjs');
const { hands, held, heldIn, idles, opens } = require('./run-test-states.cjs');
const { bareOf } = require('./run-test-steps.cjs');
const { NAME, WORD, pairsOf, saidIn } = require('./run-test-tokens.cjs');

const [NONE, NOTHING] = [[], new Map()];
/** As many tokens as a value has that is read in the place of a name, as many rows or values as are told apart, and as deep as calls are followed. */
const [LONG, MANY, DEEP] = [40, 200, 12];

/** The `tokens` with each name that `given` has as its value there. */
const putIn = (tokens, given) => (given.size === 0 ? tokens : tokens.flatMap((token, at) => (given.has(token) && !/^\??\.$/.test(tokens[at - 1] || '') && !labels(tokens, at) ? given.get(token) : [token])));
/** The same for `values` that show by themselves: a name of which something is asked or called, `asked.push(one)`, is a thing, whatever it began as. */
const putValues = (tokens, values) => (values.size === 0 ? tokens : tokens.flatMap((token, at) => (/^(?:\??\.|\[|\()$/.test(tokens[at + 1] || '') ? [token] : putIn([tokens[at - 1] || '', token, tokens[at + 1] || ''], values.has(token) ? new Map([[token, values.get(token)]]) : NOTHING).slice(1, -1))));
/** Whether tokens only name a thing, `desk` or `desk . page`. */
const isChain = (tokens) => tokens.length % 2 === 1 && tokens.every((token, at) => (at % 2 === 0 ? NAME : /^\??\.$/).test(token));
/** The tokens with what an object holds as what it was given by that name: `this . page` is `page`. */
const ofOwn = (tokens) => (tokens.includes('this') ? tokens.filter((token, at) => !(token === 'this' && tokens[at + 1] === '.' && tokens[at + 3] !== '(') && !(token === '.' && tokens[at - 1] === 'this' && tokens[at + 2] !== '(')) : tokens);
/** The names that `tokens` say by themselves, no field of another and no key. */
const namesIn = (tokens) => new Set(tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && !/^\??\.$/.test(tokens[at - 1] || '') && !labels(tokens, at)));
/** Those of the values `given` for a name that `tokens` say. */
const among = (given, tokens) => new Map([...given].filter(([name]) => tokens.has(name)));
/** The tokens with each text that is written in parts, `'Sa' + 've'`, as one, and each number that is read out of a text, `Number('10')`, as that. */
function joined(tokens) {
  const found = [];
  tokens.forEach((token, at) => {
    const last = found.length - 1;
    if (token[0] === "'" && tokens[at - 1] === '+' && found[last - 1]?.[0] === "'") found.splice(last - 1, 2, `${found[last - 1].slice(0, -1)}${token.slice(1)}`);
    else if (token === ')' && found[last - 1] === '(' && /^'\d[\d.]*'$/.test(found[last]) && /^(?:Number|parseInt|parseFloat)$/.test(found[last - 2])) found.splice(last - 2, 3, found[last].slice(1, -1));
    else found.push(token);
  });
  return found;
}

const splits = new WeakMap();
/**
 * A step as what it does: its `tokens`, the conditions it says before that, `behind`, and, where it only makes a function by a name, that name,
 * `inner`, and the `params` of it: `const land = (what) => waits(what)` does nothing until `land` is called.
 */
const splitOf = (step) => held(splits, step, () => {
  let [tokens, inner, params] = [bareOf(step.said || NONE), null, null];
  const behind = [];
  for (;;) {
    const pairs = pairsOf(tokens);
    // `if (wide) waits(1)` and `for (const one of ALL) waits(one)`
    const end = /^(?:if|for|while)$/.test(tokens[0]) && !tokens.includes('else') ? pairs.get(tokens.indexOf('(')) ?? tokens.length : tokens.length;
    if (end + 1 < tokens.length && tokens[end + 1] !== '{') {
      behind.push(`${tokens.slice(0, end + 1).join(' ')} {`);
      tokens = tokens.slice(end + 1);
      continue;
    }
    const at = tokens[0] === 'async' ? 1 : 0;
    const arrow = tokens[at] === '(' ? (pairs.get(at) ?? 0) + 1 : at + 1;
    const to = tokens[arrow] === ':' ? tokens.indexOf('=>', arrow) : arrow;
    if (step.gives?.length > 0 && inner === null && tokens[to] === '=>' && tokens[to + 1] !== '{') {
      [inner, params] = [step.gives.filter((token) => NAME.test(token) && !WORD.test(token))[0] ?? '', paramsOf(tokens.slice(0, to + 1).join(' '))];
      tokens = tokens.slice(to + 1);
      continue;
    }
    return { tokens, behind, inner, params };
  }
});

const [ids, counted] = [new WeakMap(), { many: 0 }];
/** A number for a step or for what it stands behind, by which the same one is met again. */
const idOf = (one) => held(ids, one, () => (counted.many += 1));
/** Whether tokens say a value by themselves: texts, numbers and lists of those. */
const isValue = (tokens) => tokens.length > 0 && tokens.length <= LONG && tokens.every((token, at) => LITERAL.test(token) || /^(?:[-+[\](){},:]|true|false|null)$/.test(token) || labels(tokens, at));

const aparts = new WeakMap();
/** What takes a name out of a list or an object, `const [size] = [10]`, among some steps: the `pattern` and the `value` that is given, by that name. */
const apartIn = (steps) => held(aparts, steps, () => new Map(steps.flatMap(({ said = NONE }) => {
  const end = /^(?:const|let|var)$/.test(said[0]) && /^[[{]$/.test(said[1]) ? pairsOf(said).get(1) : -1;
  return said[end + 1] === '=' && end > 0 ? said.slice(2, end).filter((token) => NAME.test(token)).map((name) => [name, { pattern: said.slice(1, end + 1), value: said.slice(end + 2) }]) : NONE;
})));

/** What a name is of the thing that `apart`, as `apartIn` gives it, takes it out of, `desk . page`, or null where that is no such thing. */
function fieldOf(apart, name) {
  if (apart?.pattern[0] !== '{' || !isChain(apart.value)) return null;
  const part = partsIn(apart.pattern).parts.find((each) => each[each[1] === ':' ? 2 : 0] === name);
  return part ? [...apart.value, '.', part[0]] : null;
}

function doneOver(states, followed) {
  const { isProduct, sayingAt, fileAt, filesBy, ownAt, takesAt, wholesAt } = states;
  const { leadsTo, runnersOf, runsAt, valuesOf } = followed;
  const [tests, stops, others, reads, alone, chains, shared, spreads] = [new WeakMap(), new Map(), new Map(), new Map(), new Map(), new Map(), new Map(), new WeakMap()];
  const stopsAt = (file) => held(stops, file, () => isProduct(file));
  /** The steps of what a file gives a name, which are read once for all that do them. */
  const stepsAt = (state, file, name) => held(heldIn(reads, state, file, () => new Map()), name, () => followed.stepsAt(state, file, name));

  /** The names that a file takes of another under a name of its own, by that: `waits` for `land` of `import { waits as land }`. */
  const calledAt = (state, file) => heldIn(others, state, file, () => new Map([...takesAt(state, file)].filter(([local, from]) => from.length === 1 && from[0].own !== local && from[0].own !== 'default' && local !== '').map(([local, [{ own }]]) => [local, [own]])));

  const apartOf = (state, file, name, beside) => apartIn(beside).get(name) ?? apartIn(ownAt(state, file).get(name) || NONE).get(name);
  /** The tokens of the one value that a name of `file` has, or null: also those of a file of data, `import rows from './rows.json'`. */
  const valueAt = (state, file, name, beside = NONE) => {
    const apart = apartOf(state, file, name, beside);
    if (apart) {
      const { pattern, value } = apart;
      const list = value.length === 1 && NAME.test(value[0]) && !pattern.includes(value[0]) ? valueAt(state, file, value[0], beside) : value;
      return (list && bind(pattern, list).get(name)) ?? null;
    }
    const value = followed.valueAt(state, file, name, beside);
    if (value || !wholesAt(state, file).has(name) || [...beside, ...(ownAt(state, file).get(name) || NONE)].some((step) => step.gives?.includes(name))) return value;
    const [data, more] = takesAt(state, file).get(name).flatMap(({ spec }) => filesBy(spec, file));
    return data?.endsWith('.json') && !more ? ownAt(state, data).get('')?.[0]?.said ?? null : null;
  };

  /** The value that a name of `file` surely has, by the tokens that say it by themselves, `'Card 12'`, or null where that does not show. */
  const plainAt = (state, file, name, beside, depth = 0) => {
    const value = valueAt(state, file, name, beside);
    if (!value || value.length > LONG) return null;
    const own = depth < 3 ? joined(plainOf(state, file, value, beside, NOTHING, depth + 1)) : value;
    return isValue(own) ? own : null;
  };
  /** The `tokens` with the values `given` and each value that shows of the other names in them: what is a page or a desk stays a name. */
  const plainOf = (state, file, tokens, beside, given, depth = 0) => {
    const values = new Map();
    for (const name of namesIn(tokens)) {
      const value = given.has(name) ? null : plainAt(state, file, name, beside, depth);
      if (value) values.set(name, value);
    }
    return putIn(putValues(tokens, values), given);
  };

  /**
   * What the steps `some` of `file` do, behind `gates`, with `params`, those of the function they stand in, for the rows of a table: `entries`, each the
   * `step` with its `file`, `name`, the function that does it or null, its words, `tokens`, and what they `mean`, with their values, and
   * `behind`, each text that it waits for with the step and the file that does, and the `rows` it stands for. Where `all` is set, also what the product does, `far`.
   */
  const doneIn = (state, file, some, { gates = NONE, params = NONE, all = false } = {}) => {
    // A name that a step says may have another value in another state.
    const [chainsBy, sharedBy] = [chains, shared].map((all) => held(all, state, () => new Map()));
    const [entries, seen, pending, calls, tables] = [[], new Map(), new Map(), new Map(), new Map()];
    /** Whether a step was met with these values, `by` them as a text, and behind no more than now. */
    const isMet = (step, by, behind) => {
      const ways = held(held(seen, step, () => new Map()), by, () => []);
      const texts = new Set(behind.map(({ text }) => text));
      if (ways.some((way) => way.every((text) => texts.has(text)))) return true;
      ways.push([...texts]);
      return false;
    };
    /** What each call that a step makes by one of `names` gives the parameters `into`. */
    const handed = ({ step, from, given, beside }, names, into) => {
      if (into.length === 0) return NOTHING;
      const call = step.calls?.find((one) => one.at !== undefined && names.includes(one.name) && step.said[one.at] === one.name);
      const open = call ? step.said.indexOf('(', call.at) : -1;
      if (open < 0) return NOTHING;
      const found = new Map();
      partsIn(step.said.slice(open)).parts.forEach((part, at) => {
        const value = into[at] && part[0] !== '.' && part[0] !== '...' ? plainOf(state, from, bareOf(part), beside, given) : null;
        if (value && value.length <= LONG) bind(into[at], value, found);
      });
      // What a parameter is given by its own name says nothing.
      for (const [name, value] of found) if (value.length === 1 && value[0] === name) found.delete(name);
      return found;
    };
    const enter = (one, given, behind, depth, far) => {
      const { step, beside } = one;
      const { tokens, behind: own } = splitOf(step);
      const waits = [...step.waits, ...own].map((text) => ({ text, step, file: one.file, given, rows: rowsAt(one, text, NONE) }));
      const mean = step.mean ? step.mean(tokens) : tokens;
      let rows = [given];
      for (const { rows: told } of [...(one.name === null ? stands(one) : NONE), ...waits]) {
        if (!told || told.length === 0) continue;
        const wider = told.flatMap((row) => rows.map((last) => new Map([...last, ...[...among(row, new Set(mean))].filter(([name]) => !given.has(name)).map(([name, value]) => [name, putIn(value, last)])])));
        if (wider.length <= MANY) rows = [...new Map(wider.map((row) => [JSON.stringify([...row]), row])).values()];
      }
      // What many tests stand behind on the same way is one list.
      const asked = waits.length === 0 ? '' : JSON.stringify([...among(given, new Set(waits.flatMap(({ text }) => tokensOf(text))))]);
      const all = waits.length === 0 ? behind : held(chainsBy, `${idOf(behind)} ${idOf(step)} ${asked}`, () => [...behind, ...waits]);
      for (const row of rows) tell(one, tokens, mean, row, all, depth, far);
    };
    /** The rows of the loop or the table that a text is the head of, or null. */
    const rowsAt = ({ file: by, name, beside }, text, into) => held(tables, `${by}\n${name}\n${text}`, () => {
      const valueOf = (one) => valueAt(state, by, one, beside);
      const rows = rowsOf(text, into, valueOf);
      // `[20, TEN]`
      for (const row of rows || NONE) for (const [one, value] of row) if (value.length === 1 && NAME.test(value[0]) && !WORD.test(value[0])) row.set(one, valueOf(value[0]) ?? value);
      return rows;
    });
    /** What the test stands behind. */
    const stands = (one) => gates.map((text) => ({ text, step: one.step, file, given: NOTHING, rows: rowsAt(one, text, params) }));
    const tell = (one, tokens, mean, given, behind, depth, far) => {
      const { step, file: by, name, beside } = one;
      const own = given.size === 0 ? given : among(given, new Set([...tokens, ...mean, ...(step.said || NONE)]));
      const values = own.size === 0 ? '' : JSON.stringify([...own]);
      if (isMet(step, values, behind)) return;
      const isHead = opens(step, NONE);
      // Many tests do one step of a helper with the same values.
      if (tokens.length > 0 && !idles(step) && !hands(step) && !isHead) {
        // `land(desk.page)` gives `page` what has that name, so `waits(page)` in it is `waits(desk.page)`, and in its own words what another says of its page.
        const kept = [...own].filter(([one, value]) => !(value.length > 1 && value.at(-1) === one && isChain(value)));
        entries.push(held(sharedBy, `${idOf(step)} ${idOf(behind)} ${name} ${far} ${values}`, () => ({ step, file: by, name, far, behind, tokens: putIn(tokens, own), near: ofOwn(kept.length < own.size ? putIn(tokens, new Map(kept)) : putIn(tokens, own)), mean: putIn(putIn(mean, own), calledAt(state, by)), given: own, beside })));
      }
      if (depth === DEEP) return;
      // What a file takes of another it does not do yet, but that runs.
      if (/^(?:import |export (?:\*|\{).* from ')/.test(step.key)) {
        for (const other of new Set(leadsTo(state, by, step, beside).map(([file]) => file))) enterFile(other, { step, from: by, name, given, behind, depth, far, beside });
        return;
      }
      const { names, fields } = leadsOf(step);
      const way = { step, from: by, name, given, behind, depth, far, beside };
      for (const said of new Set([...names.keys(), ...fields])) call(said, way);
      // The head of a function says its name, and does not call it.
      for (const [other, own] of leadsTo(state, by, step, beside)) if (!(isHead && other === by && own === name)) open(other, own, way);
    };
    /** Does the steps that stand in the functions by the name `said`, now that a step says it. */
    const call = (said, way) => {
      held(calls, said, () => []).push(way);
      for (const one of pending.get(said) || NONE) run(one, way);
    };
    const run = (one, way) => {
      const given = handed(way, [one.inner], one.params);
      const scope = way.from === one.file && way.name === one.name ? way.given : NOTHING;
      enter(one, new Map([...scope, ...given]), way.behind, way.depth + 1, way.far);
    };
    /** Does what `file` gives a name, or keeps what stands in a function in it until that is called. */
    const place = (one, way) => {
      const { inner, params: own } = splitOf(one.step);
      const inside = insideOf(one.step, one.name);
      const last = inner && inner !== one.name?.replace(/^exports /, '') ? inner : inside[inside.length - 1];
      if (last) {
        const head = last === inner ? null : [...(one.step.head ? [one.step.head] : NONE), ...one.step.waits].filter((text) => opensOf(text) === last).pop();
        const held1 = { ...one, inner: last, params: head ? paramsOf(head) : own };
        held(pending, last, () => []).push(held1);
        for (const each of calls.get(last) || NONE) run(held1, each);
        return;
      }
      if (!way) return void enter(one, NOTHING, stands(one), 0, false);
      const self = one.name.replace(/^exports /, '');
      const names = [self, ...[...takesAt(state, way.from)].filter(([, from]) => from.some((each) => each.own === self)).map(([local]) => local)];
      const given = handed(way, names, own ?? (one.step.head ? paramsOf(one.step.head) : NONE));
      enter(one, given, way.behind, way.depth + 1, way.far);
    };
    const kept = new Set();
    /** Does what a file does by itself, where something is taken of it. */
    const enterFile = (other, way) => {
      if (other === file || (stopsAt(other) && !all)) return;
      doAll(other, '', held(heldIn(alone, state, other, () => new Map()), '', () => runsAt(state, other)), { ...way, far: way.far || stopsAt(other) });
    };
    const open = (other, own, way) => {
      if (stopsAt(other) && !all) return;
      const far = way.far || stopsAt(other);
      // `export { dutch } from './desk'`
      if (!ownAt(state, other).has(own) && takesAt(state, other).has(own)) {
        const said = wholesAt(state, other).has(own) ? [...calls.keys()].flatMap((field) => [own, '.', field, ';']) : [own];
        for (const [next, name] of leadsTo(state, other, { ...saidIn(said), said, gives: NONE, waits: NONE, key: '' }, NONE, () => false)) if (next !== other || name !== own) open(next, name, way);
      }
      // The file it stands in runs with it.
      doAll(other, own, stepsAt(state, other, own), { ...way, far });
      enterFile(other, way);
    };
    const doAll = (other, name, steps, way) => {
      for (const step of steps) {
        const inner = splitOf(step).inner ?? insideOf(step, name)[0] ?? name;
        // What stands in a function in it is kept once.
        if (inner !== name.replace(/^exports /, '')) {
          if (kept.has(step)) continue;
          kept.add(step);
        }
        place({ step, file: other, name, beside: steps }, way);
      }
    };
    for (const step of some) place({ step, file, name: null, beside: some }, null);
    for (const [other, own] of runnersOf(state, file)) open(other, own, { step: { said: NONE, calls: NONE }, from: file, name: null, given: NOTHING, behind: NONE, depth: 0, far: false, beside: NONE });
    return entries;
  };

  /** Each value that shows of a name that an entry says, one entry for each: with what it says, `key`, and means, `full`, and by `words` that also as its function says it of its own page. */
  const spread = (state, entry) => held(spreads, entry, () => spreadOf(state, entry));
  const spreadOf = (state, entry) => {
    const { step, file, beside, given, behind, tokens, near, mean } = entry;
    const heads = behind.filter(({ text, step: by }) => by === step && /[({]$/.test(text)).map(({ text }) => text).concat((step.said || NONE).slice(0, (step.said || NONE).lastIndexOf('=>') + 1).join(' '));
    let all = [new Map()];
    // `const { page } = desk` makes `waits(page)` say `waits(desk.page)` as well.
    const fields = new Map();
    for (const name of namesIn(step.said || NONE)) {
      if (given.has(name)) continue;
      const taken = fieldOf(apartOf(state, file, name, beside), name);
      if (taken) fields.set(name, taken);
      if (!heads.some((text) => labelsIn(text).includes(name)) && !valued(state, file, name, beside)) continue;
      const found = [];
      const one = apartOf(state, file, name, beside) ? valueAt(state, file, name, beside) ?? NONE : plainAt(state, file, name, beside);
      if (one ? one.length === 0 || one.length > LONG : !valuesOf(state, file, name, heads, beside, found) || found.length === 0 || found.length * all.length > MANY) continue;
      all = (one ? [one] : [...new Set(found)].map((value) => [value])).flatMap((value) => all.map((each) => new Map([...each, [name, value]])));
    }
    return all.map((values) => {
      const [key, full, ...more] = [tokens, mean, near, putIn(tokens, fields)].map((some) => joined(putValues(some, values)).join(' '));
      return { ...entry, key, full, words: [...new Set([key, ...more])] };
    });
  };
  /** Whether a name may have more than one value that shows: a step gives it one, or its file does. */
  const valued = (state, file, name, beside) => beside.some((step) => step.gives?.includes(name) || (step.said || NONE).some((token, at) => token === name && step.said[at + 1] === '=')) || valueAt(state, file, name, beside) !== null;

  /** What the test `one` of a state does, as `doneIn` gives it, each entry with its values. */
  const doneBy = ({ one, state }) => held(held(tests, one, () => new Map()), state, () => doneIn(state, one.file, [...one.hooks, ...one.steps], { gates: one.gates, params: paramsAt(state, one) }).flatMap((entry) => spread(state, entry)));
  /** The parameters of the function of a test. */
  const paramsAt = (state, one) => {
    const { read } = fileAt(state, one.file);
    const [first] = one.steps.map(({ from }) => from);
    const text = first === undefined ? '' : read.text.slice(one.open + 1, first);
    const at = text.lastIndexOf('=>') >= 0 ? text.lastIndexOf('=>') + 2 : text.lastIndexOf('{') + 1;
    const said = /(?:async\s*)?(?:function[\w$\s]*)?\([^()]*\)\s*(?:=>\s*)?$|(?:async\s+)?[\w$]+\s*=>\s*$/.exec(text.slice(0, at).replace(/\{\s*$/, ''));
    return said ? paramsOf(said[0].match(/[\w$]+|=>|\S/g).join(' ')) : NONE;
  };
  /** What the test `one` of a state stands behind, as the entries of `doneBy` do. */
  const standsAt = ({ one, state }) => one.gates.map((text) => ({ text, step: one.head, file: one.file, given: NOTHING, rows: rowsOf(text, NONE, (name) => valueAt(state, one.file, name)) }));
  const lineOf = ({ step, file }, state = '') => ({ file, line: sayingAt(state, file).lineOf(step.from) });
  return { doneIn, doneBy, paramsAt, spread, standsAt, lineOf };
}

module.exports = { doneOver, joined };
