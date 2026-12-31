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

const { aroundCall, bind, fieldIn, paramsOf, rowsOf } = require('./run-test-behind.cjs');
const { LITERAL, insideOf, labels, leadsOf, madeIn, opensOf, tokensOf } = require('./run-test-followed.cjs');
const { leadsOver } = require('./run-test-leads.cjs');
const { partsIn } = require('./run-test-often.cjs');
const { labelsIn } = require('./run-test-signs.cjs');
const { groupBy, hands, held, heldIn, idles, opens } = require('./run-test-states.cjs');
const { bareOf, counts, weigh } = require('./run-test-steps.cjs');
const { textOver } = require('./run-test-text.cjs');
const { NAME, WORD, pairsOf, saidIn, tokensIn } = require('./run-test-tokens.cjs');
const { allIn, among, isChain, joined, namesIn, ofOwn, pathsIn, putIn, putValues } = require('./run-test-values.cjs');

const [NONE, NOTHING] = [[], new Map()];
/**
 * As many tokens as a value has that is read in the place of a name, as many rows or values as are told apart, as deep as calls are followed, as long
 * as a file of data is that is read, and in as many ways as a step is met with the same values: past that only behind less than each time before.
 */
const [LONG, MANY, DEEP, MUCH, WAYS] = [40, 200, 12, 50000, 20];
/** What an entry weighs, and each time that a step is met: a quarter of a million entries are too much to judge, which is some 1 GB. */
const [ENTRY, MET] = [100, 5];

/** A step that says no more than some tokens. */
const saying = (said) => ({ ...saidIn(said), said, gives: NONE, waits: NONE, key: '' });
/** What stands around a test, by the text of that alone: its steps are told of by themselves. */
const GATE = saying(NONE);
const splits = new WeakMap();
/**
 * A step as what it does: its `tokens`, what those `mean`, the conditions it says before that, `behind`, and, where it only makes a function by a
 * name, that name, `inner`, and the `params` of it: `const land = (what) => waits(what)` does nothing until `land` is called.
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
    return { tokens, mean: step.mean ? step.mean(tokens) : tokens, behind, inner, params };
  }
});

const [ids, asks, wholly, rowTexts, counted] = [...Array.from({ length: 4 }, () => new WeakMap()), { many: 0 }];
/** A number for a step or for what it stands behind, by which the same one is met again. */
/**
 * What a step stands behind: what it waits for itself, `own`, each a text with the step and the file that says it, and `up`, that of the call that led to it.
 * A way down is long, and most of it is that of many steps.
 */
class Stand {
  constructor(up, own) { Object.assign(this, { up, own }); }

  /** All of it, what is asked first before what is asked behind that. */
  all() {
    const lists = [];
    for (let at = this; at; at = at.up) lists.push(at.own);
    return lists.reverse().flat();
  }
}
const NOWHERE = new Stand(null, NONE);
const idOf = (one) => held(ids, one, () => (counted.many += 1));
/** The values that a step is met with, as one text. */
const saidOf = (given) => (given.size === 0 ? '' : JSON.stringify([...given]));
/** The rows that a text stands for as one text, null those of one that does not show them. */
const rowsOnce = (rows) => (rows === null ? '' : held(rowTexts, rows, () => JSON.stringify(rows.map((row) => [...row]))));
/** Whether tokens say a value by themselves: texts, numbers and lists of those. */
const isValue = (tokens) => tokens.length > 0 && tokens.length <= LONG && tokens.every((token, at) => LITERAL.test(token) || /^(?:[-+[\](){},:]|true|false|null)$/.test(token) || labels(tokens, at));

/** What a step gives something, `const page` of `const page = opens()`. */
const givesTo = ({ gives = NONE, said = NONE }) => (gives.length > 0 ? gives : said.slice(0, Math.max(0, said.indexOf('='))));
const [aparts, arounds, inners] = [new WeakMap(), new WeakMap(), new WeakMap()];
/**
 * Some steps, and behind each what a list in it does with each of its values, `['Till', 'Cart'].map((label) => clicks(label))`, as a step of its own
 * that stands in a loop over those: a function with a body in braces has its steps already.
 */
const withInner = (steps) => (!steps.some(({ key }) => /\. (?:map|forEach|flatMap) \( .*=> /.test(key)) ? steps : held(inners, steps, () => steps.flatMap((step) => {
  const said = step.said || NONE;
  const pairs = pairsOf(said);
  return [step, ...said.flatMap((token, open) => {
    if (token !== '(' || said[open - 2] !== '.' || !/^(?:map|forEach|flatMap)$/.test(said[open - 1])) return NONE;
    const arrow = said.findIndex((other, at) => at > open && at < pairs.get(open) && other === '=>');
    const own = arrow < 0 || said[arrow + 1] === '{' ? NONE : said.slice(arrow + 1, pairs.get(open));
    const key = bareOf(own).join(' ');
    return own.length === 0 ? NONE : [{ ...step, ...saidIn(own), said: own, gives: NONE, key, full: step.mean ? step.mean(bareOf(own)).join(' ') : key, waits: [...step.waits, `${said.slice(0, arrow + 1).join(' ')} {`] }];
  })];
})));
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

function doneOver(states, followed, wholeOf) {
  const { load, endsAt, sayingAt, fileAt, filesBy, ownAt, takesAt, wholesAt, asOne } = states;
  const { leadsTo, newsOver, runnersOf, runsAt, wholeTo, valuesOf } = followed;
  const { isText } = textOver(states);
  const [tests, callers, shows, sharedBy, others, reads, alone, chainsBy, waitsBy, data, plains, tables, runs, rans, passed] = Array.from({ length: 15 }, () => new Map());
  /** The steps of what a file gives a name, which are read once for all that do them. */
  const stepsAt = (state, file, name) => held(heldIn(reads, state, file, () => new Map()), name, () => followed.stepsAt(state, file, name));

  /** The `names` that a file takes of another under one of its own, by that, also as one `text`: `waits` for `land` of `import { waits as land }`. */
  const calledAt = (state, file) => heldIn(others, state, file, () => ((names) => ({ names, text: names.size === 0 ? '' : JSON.stringify([...names]) }))(new Map([...takesAt(state, file)].filter(([local, from]) => from.length === 1 && from[0].own !== local && from[0].own !== 'default' && local !== '').map(([local, [{ own }]]) => [local, [own]]))));

  /** All names by which `file` may say what another gives the name `own`. */
  const localsOf = (state, file, own) => ((self) => [self, ...[...takesAt(state, file)].filter(([, from]) => from.some((each) => each.own === self)).map(([local]) => local)])(own.replace(/^exports /, ''));

  const apartOf = (state, file, name, beside) => apartIn(beside).get(name) ?? apartIn(ownAt(state, file).get(name) || NONE).get(name);
  /** Whether a step of `file`, or one `beside`, gives a name something, or for a path what that says of it: `LABELS.all = 'All'`. */
  const isSet = (state, file, path, beside) => {
    const own = [...beside, ...(ownAt(state, file).get(path[0]) || NONE)];
    return path.length === 1 ? own.some((step) => givesTo(step).includes(path[0]))
      : [...own, ...(ownAt(state, file).get('') || NONE)].some(({ gives = NONE, key }) => ` ${gives.join(' ')} = ${key}`.includes(` ${path.join(' . ')} = `));
  };
  /**
   * Where the one value stands that a name of `file` has, or for a longer `path` what that says of it, `LABELS . all`: its `tokens`, and the `file`
   * and the steps `beside` by which the names in those are read, or null. A file of data, `import rows from './rows.json'`, has one as well.
   */
  const standsFor = (state, file, path, beside = NONE, depth = 0) => {
    const [name, ...fields] = path;
    if (depth > 6) return null;
    const away = isSet(state, file, [name], beside) || apartOf(state, file, name, beside) ? null : awayOf(state, file, name);
    if (away && !away.other.endsWith('.json')) {
      // `import * as labels from './labels'`
      const isWhole = fields.length > 0 && wholesAt(state, file).has(name) && ownAt(state, away.other).has(fields[0]);
      return standsFor(state, away.other, isWhole ? fields : [away.own, ...fields], NONE, depth + 1);
    }
    if (fields.length > 0) {
      if (isSet(state, file, path, beside)) return null;
      return fields.reduce((last, field) => {
        const by = last && last.tokens.length === 1 && NAME.test(last.tokens[0]) ? standsFor(state, last.file, last.tokens, last.beside, depth + 1) : last;
        const tokens = by && fieldIn(by.tokens, field);
        return tokens && { ...by, tokens };
      }, standsFor(state, file, [name], beside, depth + 1));
    }
    const apart = apartOf(state, file, name, beside);
    if (apart) {
      const { pattern, value } = apart;
      const list = value.length === 1 && NAME.test(value[0]) && !pattern.includes(value[0]) ? standsFor(state, file, value, beside, depth + 1) : { tokens: value, file, beside };
      const tokens = list && bind(pattern, list.tokens).get(name);
      return tokens ? { ...list, tokens } : null;
    }
    if (!away) return ((tokens) => tokens && { tokens, file, beside })(followed.valueAt(state, file, name, beside));
    const tokens = wholesAt(state, file).has(name) ? dataAt(state, away.other) : null;
    return tokens ? { tokens, file: away.other, beside: NONE } : null;
  };
  /** All that a file of data says, or null where that is much. */
  const dataAt = (state, file) => heldIn(data, state, file, () => (({ read }) => (read.text.length > MUCH ? null : tokensIn(read, 0, read.text.length)))(sayingAt(state, file)));
  /** What gives a name that `file` takes of another. */
  const passedTo = (state, file, name) => held(heldIn(passed, state, file, () => new Map()), name, () => leadsTo(state, file, saying([name]), NONE, () => false));
  /** The one file, `other`, that a name of `file` is taken of, and the name it has there, `own`, or null. */
  const awayOf = (state, file, name) => {
    const [first, more] = (takesAt(state, file).get(name) || NONE).flatMap(({ spec, own }) => filesBy(spec, file).map((other) => ({ other, own })));
    if (!first || more) return null;
    if (first.other.endsWith('.json') || [ownAt, takesAt].some((at) => at(state, first.other).has(first.own))) return first;
    // `export * from './labels'`
    const [there, ...others] = passedTo(state, file, name);
    return there && others.length === 0 ? { other: there[0], own: there[1] } : first;
  };
  /** The tokens of that value. */
  const valueAt = (state, file, name, beside) => standsFor(state, file, [name], beside)?.tokens ?? null;
  /** The same for run-test-behind.cjs, which asks for the names in it in turn. */
  const valuesBy = (state, file, beside) => (path) => {
    const value = standsFor(state, file, path, beside);
    return value && { tokens: value.tokens, valueOf: valuesBy(state, value.file, value.beside) };
  };

  /**
   * The value that a name of `file`, or what a `path` says of it, surely has, by the tokens that say it by themselves, `'Card 12'`, or null where
   * that does not show.
   */
  const plainAt = (state, file, path, beside, depth = 0) => held(held(heldIn(plains, state, file, () => new Map()), beside, () => new Map()), `${depth} ${path.join(' . ')}`, () => {
    const value = standsFor(state, file, path, beside);
    if (!value || value.tokens.length > LONG) return null;
    const own = depth < 3 ? joined(plainOf(state, value.file, value.tokens, value.beside, NOTHING, depth + 1)) : value.tokens;
    return isValue(own) ? own : null;
  });
  /** The `tokens` with the values `given` and each value that shows of the other names in them: what is a page or a desk stays a name. */
  const plainOf = (state, file, tokens, beside, given, depth = 0) => {
    const values = new Map();
    for (const [said, path] of pathsIn(tokens)) {
      const value = given.has(path[0]) ? null : plainAt(state, file, path, beside, depth);
      if (value) values.set(said, value);
    }
    return putIn(putValues(tokens, values), given);
  };

  /**
   * What the steps `some` of `file` do, behind `gates`, with `params`, those of the function they stand in, for the rows of a table: one entry for each value
   * that shows of the names in a step, the `step` with its `file`, `name`, the function that does it or null, what `spread` gives of its words, and `behind`,
   * a `Stand` of each text that it waits for, with the step and the file that does and the `rows` it stands for. Where `all` is set, also what the product
   * does, `far`. `cells` is given each step by its values, with what called for it. Where `isRun` is set, a file that a step only reads as a text does nothing.
   */
  const doneIn = (state, file, some, { gates = NONE, params = NONE, all = false, cells = null, isRun = false } = {}) => {
    const [entries, seen, textsBy, pending, calls, rowsBy] = [[], ...Array.from({ length: 5 }, () => new Map())];
    /** Whether a step was met with these values, `by` them as a text, and behind no more than now. */
    const isMet = (step, by, behind) => {
      const ways = held(held(seen, step, () => new Map()), by, () => []);
      weigh(load, MET + ways.length);
      for (let up = behind; up; up = up.up) if (ways.includes(up)) return true;
      const [texts, ...others] = [behind, ...ways].map((way) => held(textsBy, way, () => new Set(way.all().map(({ text }) => text))));
      if (others.some((way) => [...way].every((text) => texts.has(text)) || (ways.length >= WAYS && way.size <= texts.size))) return true;
      ways.push(behind);
      return false;
    };
    /** What each call that a step makes by one of `names` gives the parameters `into` of a function of the file `by`. */
    const handed = ({ step, from, given, beside }, names, into, by) => {
      if (into.length === 0) return NOTHING;
      const call = step.calls?.find((one) => one.at !== undefined && names.includes(one.name) && step.said[one.at] === one.name);
      const open = call ? step.said.indexOf('(', call.at) : -1;
      if (open < 0) return NOTHING;
      const found = new Map();
      const { parts } = partsIn(step.said.slice(open));
      // `...more` may be any of what comes there.
      const shown = parts.findIndex(([first]) => first === '.');
      into.slice(0, shown < 0 ? into.length : shown).forEach((param, at) => {
        const value = parts[at] && plainOf(state, from, bareOf(parts[at]), beside, given);
        const own = param.other ? Object.assign([...param], { other: plainOf(state, by, param.other, NONE, NOTHING) }) : param;
        if (!value || value.length <= LONG) bind(own, value, found);
      });
      // What a parameter is given by its own name says nothing.
      for (const [name, value] of found) if (value.length === 1 && value[0] === name) found.delete(name);
      return found;
    };
    /**
     * What a function by `key` is given on this way down, `on` the functions around it: where one of those is the same, `matches(value.part)` in
     * `matches`, only what stands for itself or was given on the way. What it does there it does already, and each value made of the last one would
     * be another way without end.
     */
    const onceMore = (key, given, on) => {
      const around = [];
      for (let up = on; up; up = up.on) around.push(up);
      if (!around.some((up) => up.key === key)) return given;
      const known = new Set(around.flatMap((up) => [...up.given.values()].map((value) => value.join(' '))));
      return new Map([...given].filter(([, value]) => value.length === 1 || known.has(value.join(' '))));
    };
    const enter = (one, given, { behind, depth, far, on = null }) => {
      const { step, beside } = one;
      const { tokens, mean, behind: own } = splitOf(step);
      const waits = waitsOf(one, [...step.waits, ...own], given);
      let rows = [given];
      for (const { rows: told } of [...(one.name === null ? stands(one).all() : NONE), ...waits]) {
        if (!told || told.length === 0) continue;
        const wider = told.flatMap((row) => rows.map((last) => new Map([...last, ...[...among(row, new Set(allIn(mean)))].filter(([name]) => !given.has(name)).map(([name, value]) => [name, putIn(value, last)])])));
        if (wider.length <= MANY) rows = [...new Map(wider.map((row) => [JSON.stringify([...row]), row])).values()];
      }
      // What a condition of the step itself asks is done without that.
      const [all, before] = [waits, waits.slice(0, step.waits.length)].map((some) => chained(one, some.length, some, given, behind));
      for (const row of rows) tell(one, tokens, mean, row, { behind: all, before, depth, far, on });
    };
    /** Each of the `texts` as what the step of `one` stands behind. */
    const waitsOf = (one, texts, given) => texts.map((text) => ({ text, step: one.step, file: one.file, given, rows: rowsAt(one, text, NONE) }));
    /** What a step, or what it calls, stands behind with its `waits`, told apart by `name`: what many tests do on the same way is one list. */
    const chained = ({ step, file: by }, name, waits, given, behind) => {
      if (waits.length === 0) return behind;
      const asked = given.size === 0 ? '' : saidOf(among(given, held(held(asks, step, () => new Map()), name, () => new Set(waits.flatMap(({ text }) => tokensOf(text))))));
      const own = held(waitsBy, `${idOf(step)} ${by} ${name} ${asked} ${waits.map(({ rows }) => rowsOnce(rows)).join(' ')}`, () => {
        weigh(load, waits.length);
        return waits;
      });
      return held(held(chainsBy, behind, () => new Map()), own, () => {
        weigh(load, 1);
        return new Stand(behind, own);
      });
    };
    /** The `way` with what stands around the call of a function, by one of `names`, in the step that calls it. */
    const inCall = (way, names) => {
      const { step, from, name, given, behind, before, beside } = way;
      if (behind !== before && !names.some((each) => splitOf(step).tokens.includes(each))) return { ...way, behind: before };
      const texts = held(held(arounds, step, () => new Map()), names.join(' '), () => aroundCall(splitOf(step).tokens, names, beside));
      const one = { step, file: from, name, beside };
      return texts.length === 0 ? way : { ...way, behind: chained(one, names.join(' '), waitsOf(one, texts, given), given, behind) };
    };
    /** The rows of the loop or the table that a text is the head of, or null. */
    const rowsAt = ({ file: by, name, beside }, text, into) => held(name === null ? rowsBy : held(heldIn(tables, state, by, () => new Map()), name, () => new Map()), text, () => rowsOf(text, into, valuesBy(state, by, beside)));
    /** What the test stands behind: one list for all that stand behind the same. */
    const stands = (one) => {
      if (gates.length === 0) return NOWHERE;
      const all = gates.map((text) => ({ text, step: GATE, file, given: NOTHING, rows: rowsAt(one, text, params) }));
      return held(chainsBy, JSON.stringify([file, all.map(({ text, rows }) => [text, rowsOnce(rows)])]), () => new Stand(null, all));
    };
    /** The `tokens` of a step with the value of a list at each place that a loop which counts `given` it: `ALL[1]` for the second time of `ALL[at]`. */
    const placedIn = ({ step, file: by, beside }, tokens, given) => {
      const said = step.said || NONE;
      const isPlace = (token, at) => token === '[' && said[at + 2] === ']' && /^\d+$/.test(given.get(said[at + 1])?.join(' ') ?? '');
      if (given.size === 0 || !said.some(isPlace)) return tokens;
      const lists = new Set(said.filter((token, at) => isPlace(said[at + 1], at + 1) && !given.has(token)));
      const paths = [...pathsIn(tokens)].filter(([, [name, ...path]]) => lists.has(name) && path.some((each) => /^\d+$/.test(each)));
      return putValues(tokens, new Map(paths.map(([text, path]) => [text, plainAt(state, by, path, beside)]).filter(([, value]) => value)));
    };
    const tell = (one, tokens, mean, given, { behind, before, depth, far, on }) => {
      const { step, file: by, name, beside } = one;
      // `module.exports = { land }` calls nothing. `export { land as sail }` tells what `sail` is.
      if (hands(step) && !step.said.includes('as')) return;
      const own = given.size === 0 ? given : among(given, held(wholly, step, () => new Set(allIn([...tokens, ...mean, ...(step.said || NONE)]))));
      const values = saidOf(own);
      const cell = cells && held(held(cells, step, () => new Map()), values, () => ({ step, isOwn: name === null, by: [] }));
      cell?.by.push(on);
      if (isMet(step, values, behind)) return;
      // Also one that says what it is where nothing is given, `land(page, what = 'Till') {`.
      const isHead = opens(step, [step]);
      // Many tests do one step of a helper with the same values.
      if (tokens.length > 0 && !idles(step) && !isHead) {
        // `land(desk.page)` gives `page` what has that name, so `waits(page)` in it is `waits(desk.page)`, and in its own words what another says of its page.
        const kept = [...own].filter(([one, value]) => !(value.length > 1 && value.at(-1) === one && isChain(value)));
        // Another state may give a name in it another value, and a file by another name the same steps.
        const shown = shownAt(state, one, depth === 0 ? gates : NONE);
        entries.push(...held(held(sharedBy, step, () => new Map()), `${idOf(behind)} ${by} ${name} ${far} ${shown.text} ${calledAt(state, by).text} ${values}`, () => {
          const said = placedIn(one, putIn(tokens, own), own);
          const near = ofOwn(kept.length < own.size ? putIn(tokens, new Map(kept)) : said);
          return spread({ step, file: by, name, far, behind, tokens: said, near, mean: placedIn(one, putIn(putIn(mean, own), calledAt(state, by).names), own), given: own, beside }, shown);
        }));
      }
      if (depth === DEEP) return;
      // What a file takes of another it does not do yet, but that runs.
      if (/^(?:import |export (?:\*|\{).* from ')/.test(step.key)) {
        for (const other of new Set(leadsTo(state, by, step, beside).map(([file]) => file))) enterFile(other, { step, from: by, name, given, behind, depth, far, on, cell, beside });
        return;
      }
      const { names, fields } = leadsOf(step);
      const way = { step, from: by, name, given, behind, before, depth, far, on, cell, beside };
      // `const land = async () => {` says the name that it gives, and does not call it, nor does a class or an object that of its methods.
      const made = new Set([...madeIn(step), ...(isHead ? givesTo(step) : NONE)]);
      for (const said of new Set([...names.keys(), ...fields])) if (!made.has(said)) call(said, inCall(way, [said]));
      // The head of a function says its name, and does not call it.
      for (const [other, own] of leadsTo(state, by, step, beside, null, isRun ? (spec) => isText(state, by, step, spec) : null)) if (!(isHead && other === by && own === name)) open(other, own, inCall(way, localsOf(state, by, own)));
    };
    /** Does the steps that stand in the functions by the name `said`, now that a step says it. */
    const call = (said, way) => {
      held(calls, said, () => []).push(way);
      for (const one of pending.get(said) || NONE) run(one, way);
    };
    const run = (one, way) => {
      const given = handed(way, [one.inner], one.params, one.file);
      const scope = way.from === one.file && way.name === one.name ? way.given : NOTHING;
      into(one, `${one.file}\n${one.name}\n${one.inner}`, new Map([...scope, ...given]), way);
    };
    /** Does a step of the function by `key` that a step on the `way` calls. */
    const into = (one, key, given, way) => {
      const own = onceMore(key, given, way.on);
      enter(one, own, { ...way, depth: way.depth + 1, on: { key, given: own, on: way.on, cell: way.cell } });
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
      if (!way) return void enter(one, NOTHING, { behind: stands(one), depth: 0, far: false });
      const given = handed(way, localsOf(state, way.from, one.name), own ?? (one.step.head ? paramsOf(one.step.head) : NONE), one.file);
      into(one, `${one.file}\n${one.name}`, given, way);
    };
    const kept = new Set();
    /** Does what a file does by itself, where something is taken of it. */
    const enterFile = (other, way) => {
      if (other === file || (endsAt(other) && !all)) return;
      doAll(other, '', held(heldIn(alone, state, other, () => new Map()), '', () => runsAt(state, other)), { ...way, far: way.far || endsAt(other) });
    };
    const newsOf = newsOver(state, calls);
    /** Does what `other` gives by the name `own`. What was `met` for this step was done, unless a name by which a file is taken as a whole, or one that hands on such a name, leads to more by now. */
    const open = (other, own, way, met = new Map()) => {
      if (endsAt(other) && !all) return;
      // `export { dutch } from './desk'`
      const passes = !ownAt(state, other).has(own) && takesAt(state, other).has(own);
      const isWhole = passes && wholesAt(state, other).has(own);
      const [key, news] = [`${other}\n${own}`, passes ? newsOf(other, own) : 0];
      counts(load, 1);
      if (met.get(key) === news) return;
      met.set(key, news);
      const ways = isWhole ? wholeTo(state, other, own, calls) : passes ? passedTo(state, other, own) : NONE;
      for (const [next, name] of ways) if (next !== other || name !== own) open(next, name, way, met);
      doAll(other, own, stepsAt(state, other, own), { ...way, far: way.far || endsAt(other) });
      // The file it stands in runs with it, once for this step.
      if (!met.has(other)) enterFile(other, way);
      met.set(other, true);
    };
    const doAll = (other, name, steps, way) => {
      for (const step of withInner(steps)) {
        const inner = splitOf(step).inner ?? insideOf(step, name)[0] ?? name;
        // What stands in a function in it is kept once.
        if (inner !== name.replace(/^exports /, '')) {
          if (kept.has(step)) continue;
          kept.add(step);
        }
        place({ step, file: other, name, beside: steps }, way);
      }
    };
    for (const step of withInner(some)) place({ step, file, name: null, beside: some }, null);
    for (const [other, own] of runnersOf(state, file)) open(other, own, { step: { said: NONE, calls: NONE }, from: file, name: null, given: NOTHING, behind: NOWHERE, depth: 0, far: false, beside: NONE });
    return entries;
  };

  /**
   * What shows in a state of the names that a step of `file` says behind the `gates` of its test, with it as one `text`: `names`, of each that `taken` of
   * which it is a field, `const { page } = desk`, the one value it has, `one`, or those it may have, `some`, and `paths`, the value of each thing that is
   * said of one.
   */
  const shownAt = (state, { step, file, beside }, gates) => held(held(heldIn(held(shows, beside, () => new Map()), state, file, () => new Map()), step, () => new Map()), gates.join('\n'), () => {
    const said = step.said || NONE;
    const heads = [...[...gates, ...step.waits, ...splitOf(step).behind].filter((text) => /[({]$/.test(text)), said.slice(0, said.lastIndexOf('=>') + 1).join(' ')];
    const names = [...namesIn(said)].map((name) => {
      const taken = fieldOf(apartOf(state, file, name, beside), name);
      if (!heads.some((text) => labelsIn(text).includes(name)) && !valued(state, file, name, beside)) return { name, taken };
      const found = [];
      const one = apartOf(state, file, name, beside) ? valueAt(state, file, name, beside) ?? NONE : plainAt(state, file, [name], beside);
      if (one) return { name, taken, ...(one.length > 0 && one.length <= LONG && { one }) };
      return { name, taken, ...(valuesOf(state, file, name, heads, beside, found) && found.length > 0 && { some: found }) };
    }).filter(({ taken, one, some }) => taken || one || some);
    const paths = [...pathsIn(said)].filter(([, path]) => path.length > 1).map(([text, path]) => [text, path[0], plainAt(state, file, path, beside)]).filter(([, , value]) => value);
    return { names, paths, text: names.length + paths.length === 0 ? '' : JSON.stringify([names, paths]) };
  });
  /**
   * Each value that shows of a name that an entry says, one entry for each: with what it says, `key`, and means, `full`, and by `words` that also as its
   * function says it of its own page.
   */
  const spread = (entry, { names, paths }) => {
    const { given, tokens, near, mean } = entry;
    let all = [new Map()];
    // `const { page } = desk` makes `waits(page)` say `waits(desk.page)` as well.
    const fields = new Map();
    for (const { name, taken, one, some } of names) {
      if (given.has(name)) continue;
      if (taken) fields.set(name, taken);
      if (!one && !(some?.length * all.length <= MANY)) continue;
      all = (one ? [one] : [...new Set(some)].map((value) => [value])).flatMap((value) => all.map((each) => new Map([...each, [name, value]])));
    }
    weigh(load, ENTRY + all.length * MET);
    for (const [said, name, value] of paths) if (!given.has(name)) all.forEach((each) => each.set(said, value));
    return all.map((values) => {
      const [key, full, ...more] = [tokens, mean, near, putIn(tokens, fields)].map((some) => joined(putValues(some, values)).join(' '));
      return { ...entry, key, full, words: [...new Set([key, ...more])] };
    });
  };
  /** Whether a name may have more than one value that shows: a step gives it one, or its file does. */
  const valued = (state, file, name, beside) => beside.some((step) => step.gives?.includes(name) || (step.said || NONE).some((token, at) => token === name && step.said[at + 1] === '=')) || valueAt(state, file, name, beside) !== null;

  const runOf = ({ one, state }, cells, isRun) => doneIn(state, one.file, asOne(state, one.file, one.path, [...one.hooks, ...one.steps]), { gates: one.gates, params: paramsAt(state, one), cells, isRun });
  /** What the test `one` of a state does, as `doneIn` gives it, with the test that it was read of, `each`: many states have that one. */
  const doneBy = (each) => held(held(tests, each.one, () => new Map()), each.state, () => held(runs, wholeOf(each), () => Object.assign(runOf(each), { each })));
  /** The same without what stands in a file that it only reads as a text: few are asked for it. */
  const ranBy = (each) => held(rans, each.one, () => runOf(each, null, true));
  /** What a test says itself that leads to an entry of all it does, `run`, by the `cells` of that. */
  const callsIn = leadsOver(saidOf);
  /** The same for the test `one` of a state: few are asked for it, so it is read again for those. */
  const callsOf = (each, was) => {
    const run = doneBy(each);
    const cells = held(callers, run, () => { const all = new Map(); runOf(run.each, all); return all; });
    return callsIn(run, cells, was);
  };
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
  const standsAt = ({ one, state }) => one.gates.map((text) => ({ text, step: one.head, file: one.file, given: NOTHING, rows: rowsOf(text, NONE, valuesBy(state, one.file, NONE)) }));
  const lineOf = ({ step, file }, state = '') => ({ file, line: sayingAt(state, file).lineOf(step.from) });
  return { callsIn, callsOf, doneIn, doneBy, paramsAt, ranBy, standsAt, lineOf };
}

module.exports = { doneOver, idOf };
