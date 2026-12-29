'use strict';

/**
 * What an answer for a test that is put back under the base's skip is held against (run-test-answer.cjs): what stands under that very skip
 * and not in the base's own test there, and how the tests read that it is told with.
 *
 * A step that no test surely runs any more is muted where it stands there, and no answer opens that. Under the skip stands what its tests
 * say, their hooks and their tables with them, and what they run in turn, also in other files. What a running test surely runs as well is
 * not muted by it, but where that has a condition the skipped test may be the one that meets it. It is asked in the ways that
 * run-test-went.cjs asks it of all that may not run: in the very words of a step or in what they mean, by a name that is said less often
 * than it was, and by a part of it. A name that many tests drive tells of a step there only with a text like what that said and no running test
 * hands to it, or with a name that no running test gives it, which may stand for that: all else that is said by it is what each test drives, the
 * words of a check and of a role with it, and the reader of the answer is told of the step. A name there is followed to the values it may have, in
 * a loop, a list and another file, and where those do not show it may stand for each. What the base's own test has as well, as often, is the base's.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { readCode } = require('./run-test-calls.cjs');
const { isDone } = require('./run-test-often.cjs');
const { hiddenIn, labelsIn, meanOf, signsOf, toldIn } = require('./run-test-signs.cjs');
const { held, heldIn, idles, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');
const { NAME, WORD, looksIn, pairsOf, saidIn, tokensIn } = require('./run-test-tokens.cjs');

const NONE = [];
/** A path to a file as a step names it, `await import('./helpers')`. */
const SPEC = /^'(?:\.{1,2}|[@~#]\w*)\//;
const LITERAL = /^['`/\d]/;
/** Whether the token at `at` is the key of an option, `{ exact: true }`, or the flags of a pattern, `/kilo/i`: neither stands for a value. */
const labels = (tokens, at) => (tokens[at + 1] === ':' && /^[{,]$/.test(tokens[at - 1] || '')) || (/^[a-z]+$/.test(tokens[at]) && /^\/.+\/$/.test(tokens[at - 1] || ''));
/** The names among `tokens` that stand for something: none only looks at a value, is a field or a key, or is a word of a loop. */
const namesOf = (tokens) => {
  const looks = looksIn(tokens, pairsOf(tokens));
  return tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && !looks.has(at) && tokens[at - 1] !== '.' && !labels(tokens, at));
};
/** The names that a step says and that have no one value in its test. */
const openIn = (step) => {
  const [tokens, said] = [meanOf(step), new Set(step.said)];
  const looks = looksIn(tokens, pairsOf(tokens));
  return [...new Set(tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && !looks.has(at) && !labels(tokens, at) && said.has(token)))];
};
/** What reads a number out of a text, or makes a text of it. */
const TURNS = /^(?:Number|parseInt|parseFloat|BigInt|String|\+)$/;
/** The names that a step hands to a call, and not what it calls or calls that on: `desk.row(one).first()` hands on `one`. */
const handsIn = (step) => {
  const tokens = meanOf(step);
  const [pairs, inner] = [pairsOf(tokens), new Set()];
  const looks = looksIn(tokens, pairs);
  for (const [at, to] of pairs) if (to > at && !(tokens[at] === '(' && looks.has(at - 1))) for (let each = at + 1; each < to; each += 1) inner.add(each);
  return new Set(tokens.filter((token, at) => inner.has(at) || !(tokens[at + 1] === '.' || (tokens[at + 1] === '(' && tokens[at - 1] === '.'))));
};
/** What a step gives the names of its file or test, `names`, by a statement or by itself, and the `tokens` that say what. */
const givenBy = ({ said, gives }) => {
  const tokens = gives.length > 0 ? [...gives, '=', ...said] : said;
  const pairs = pairsOf(tokens);
  let at = 0;
  while (at < tokens.length && tokens[at] !== '=') at = (pairs.get(at) > at ? pairs.get(at) : at) + 1;
  const names = tokens.slice(0, at).filter((token) => NAME.test(token) && !WORD.test(token));
  return at < tokens.length && (names.length === 1 || /^(?:export|const|let|var)$/.test(tokens[0])) ? { names, tokens: tokens.slice(at + 1) } : { names: NONE, tokens: NONE };
};
/** What gives each value of a list or an object, or a test each row of its table, and changes none. */
const LISTS = /^(?:forEach|entries|values|keys|Object|each|it|test|describe)$/;
/** A value that a list gives, as a text and as a number: `Number('10')`. */
const eitherWay = (token) => (/^\d[\d.]*$/.test(token) ? [token, `'${token}'`] : /^'\d[\d.]*'$/.test(token) ? [token, token.slice(1, -1)] : [token]);
/** What a text calls that is read as code further on, `run('waits(1)')`. */
const inText = (tokens) => tokens.filter((token) => /^['`]/.test(token)).flatMap((token) => [...token.matchAll(/([\w$]+)\s*\(/g)].map(([, name]) => name));
/** The texts that are written in parts among `tokens`, `'Sa' + 've'`, each as one. */
const sumsIn = (tokens) => tokens.join(' ').match(/'[^']*'(?: \+ '[^']*')+/g)?.map((sum) => sum.replaceAll("' + '", '')) || NONE;
/** The texts and numbers of a step, also by what its names mean. */
const textsIn = (step) => [...new Set([step.said || NONE, meanOf(step)].flatMap((tokens) => [...tokens.filter((token) => /^(?:['`\d]|\/.)/.test(token)), ...sumsIn(tokens)]))];
/** A word that stands in most texts, and a value that most checks have. */
const [FILLER, COMMON] = [/^(?:the|and|for|der|die|das|und|les|des|los|las|una)$/, /^(?:[01]|'')$/];
/** What a text says beside the holes in it, `all` its words and numbers, and those that tell it from another, `own`: none is short, or stands in most, where it has another. */
const spokenIn = (text) => {
  const all = text.toLowerCase().replace(/\$\{[^{}]*\}/g, ' ').match(/\p{L}+|\p{N}+/gu) || NONE;
  const own = all.filter((word) => /^(?:\p{L}{3,}|\p{N}+)$/u.test(word) && !FILLER.test(word) && !COMMON.test(word));
  return { all, own: own.length > 0 ? own : all };
};
/** Whether two texts may be of one step: one says what tells the other, as a part of it, also of a word, `/^Hot/`, or worked out, or both say a word that is none of the `common` ones. */
function isLike(one, other, common) {
  const [mine, theirs] = [one, other].map(spokenIn);
  const within = (some, all, text) => (some.length > 0 ? some.every((word) => all.some((each) => each === word || (/^\p{L}{3,}$/u.test(word) && each.includes(word)))) : text.includes('${') || one === other);
  return within(mine.own, theirs.all, one) || within(theirs.own, mine.all, other) || mine.own.some((word) => !common.has(word) && theirs.own.includes(word));
}
/** What stands around a test and not before it: the head of a loop, of a condition or of a table. */
const AROUND = /[({]$/;
/** The tokens of a text of tokens. */
const tokensOf = (text) => text.match(/'[^']*'|`[^`]*`|\S+/g) || NONE;
/** A step that says `tokens` as well, and by `names` also what it takes under another name: the row of a table is said by each step it is handed to. */
const withMore = (step, tokens, names = NONE) => (tokens.length + names.length === 0 ? step
  : { ...step, said: tokens.length === 0 ? step.said : [...step.said, ',', ...tokens], names: new Set([...step.names, ...wordsOf(saidIn(tokens)), ...names]) });

/** What a function begins with that something is given. */
const MADE = /^(?:async )?(?:function |\( .*=>|[\w$]+ =>)/;
/** The names by which a step makes a function that are no names of its file: a method, a field, or what is left for all, `globalThis.dutch = () => {}`. */
const madeIn = ({ said: tokens, key, gives }) => {
  const pairs = pairsOf(tokens);
  return new Set([...(MADE.test(key) ? gives : NONE), ...tokens.filter((token, at) => {
    const next = tokens[at + 1];
    if (next === '(') return /^[{:]$/.test(tokens[pairs.get(at + 1) + 1] || '');
    const from = tokens[at + 2] === 'async' ? at + 3 : at + 2;
    return /^[:=]$/.test(next || '') && (/^(?:function|\()$/.test(tokens[from] || '') || tokens[from + 1] === '=>');
  })]);
};

/**
 * Follows a name in a state of the files of an item, as a step of `file` says it behind the `heads` of its loops and `beside` the other steps of its
 * test or function: puts the values it may have, those of a whole list, in `found`, and gives whether each of them shows.
 */
function followOver({ ownAt, takesAt, filesBy }) {
  const follow = (state, file, name, heads, beside, found, seen = new Set()) => {
    const key = `${file}\n${name}`;
    if (seen.has(key)) return true;
    seen.add(key);
    const given = (steps) => steps.map(givenBy).filter(({ names }) => names.includes(name));
    const near = [...heads.filter((text) => labelsIn(text).includes(name)).map((text) => ({ names: labelsIn(text), tokens: tokensOf(text) })), ...given(beside)];
    const all = near.length > 0 ? near : given(ownAt(state, file).get(name) || NONE);
    const told = all.map(({ names, tokens }) => {
      found.push(...tokens.filter((token) => LITERAL.test(token)).flatMap(eitherWay));
      return namesOf(tokens).filter((each) => !names.includes(each) && !LISTS.test(each)).map((each) => follow(state, file, each, heads, beside, found, seen)).every(Boolean)
        && !tokens.some((token, at) => token === '(' && NAME.test(tokens[at - 1] || '') && !WORD.test(tokens[at - 1]) && !LISTS.test(tokens[at - 1]));
    });
    const far = all.length > 0 ? NONE : (takesAt(state, file).get(name) || NONE).flatMap(({ spec, own }) => filesBy(spec, file).map((other) => follow(state, other, own, NONE, NONE, found, seen)));
    return told.length + far.length > 0 && [...told, ...far].every(Boolean);
  };
  return follow;
}

/** Walks what the files of an item run in a state (run-test-states.cjs), `near` those that hold code beside the test files, of which a test may use what they leave behind. */
function walkOver({ ownAt, takesAt, filesBy }, near) {
  const [taken, makers] = [new Map(), new Map()];
  /** The names of a file whose steps make a function by another, by that. */
  const makersOf = (state, file) => heldIn(makers, state, file, () => {
    const by = new Map();
    for (const [maker, steps] of ownAt(state, file)) for (const name of new Set(steps.flatMap((step) => [...madeIn(step)]))) held(by, name, () => []).push(maker);
    return by;
  });
  /** The files that a file takes something of in a state. */
  const takenBy = (state, file) => heldIn(taken, state, file, () => [...takesAt(state, file).values()].flat().flatMap(({ spec }) => filesBy(spec, file)));
  /**
   * What the steps `some` of `file` run in a state, and what that does in turn: each step once, `step`, with its `file`, and `alone`, whether it is
   * none that a function in `ran`, those by their file and name that running tests surely run, surely does.
   */
  return (state, file, some, ran = new Set()) => {
    const [names, wide, spoken, found] = [new Map(), new Set(), new Set(), []];
    const add = (by, name) => names.set(`${by}\n${name}`, [by, name]);
    const gives = (by, name) => ownAt(state, by).has(name) || takesAt(state, by).has(name);
    /** All of a file that is taken as a whole, by what is said of it, or by each name where `every` is set. */
    const widen = (other, every = false) => {
      wide.add(other);
      ['', ...(every ? ownAt(state, other).keys() : spoken)].forEach((name) => add(other, name));
    };
    const speak = (by, step) => {
      for (const word of wordsOf(step)) {
        spoken.add(word);
        [by, ...wide].forEach((each) => add(each, word));
      }
      // `Object.values(how)` and `how[name]` may be each thing in the file that `how` is the whole of, and `how.land` is one.
      step.said.forEach((token, at) => {
        const some = SPEC.test(token) ? filesBy(token.slice(1, -1), by) : /^\??\.$/.test(step.said[at + 1] || '') ? NONE
          : (takesAt(state, by).get(token) || NONE).flatMap(({ spec, own }) => filesBy(spec, by).filter((other) => !gives(other, own)));
        some.forEach((other) => widen(other, true));
      });
    };
    some.forEach((step) => speak(file, step));
    for (const [key, [by, name]] of names) {
      const [own, takes] = [ownAt(state, by).get(name) || NONE, takesAt(state, by).get(name) || NONE];
      for (const { spec, own: theirs } of takes) {
        for (const other of filesBy(spec, by)) if (gives(other, theirs)) add(other, theirs); else widen(other);
      }
      // `desk.dutch(1)` tells of no file: any that the item changed, or that this one takes something of, may make it.
      for (const other of own.length + takes.length > 0 || name === '' ? NONE : new Set([by, ...near, ...takenBy(state, by)])) {
        (makersOf(state, other).get(name) || NONE).forEach((maker) => add(other, maker));
      }
      for (const step of own) {
        found.push({ step, file: by, alone: !(ran.has(key) && isDone(step)), beside: own });
        speak(by, step);
      }
    }
    return found;
  };
}

/**
 * Reads what stands under a skip, `now`, and in the tests of each of the `bases` that this is put back from: each a list of places, with a
 * `state`, a `file`, and `ranges`, where the tests and groups stand there. Gives, by what a view of run-test-went.cjs tells of the running
 * tests, what that asks of all that may not run, asked of this alone: `whereIs`, `named` and `inPart`, each the place or null.
 * `shared` tells whether more than one test calls a name as often as it did, and `apart` which signs none of those says with such a name.
 */
function underOver(states, { walk, shared, apart, sayers }, now, bases) {
  const { fileAt, sayingAt, takesAt } = states;
  const follow = followOver(states);
  /** All that is said at a place: each step with its `text`, the `names` in it, those that show no value, `open`, and all such in what it means, `hides`, its `place`, whether it surely is done, `done`, and what it runs, `far`, and `near`, what no running test does. */
  const saidAt = (made, ran) => ({ state, file, ranges }) => {
    const { read, tests, parts } = fileAt(state, file);
    const within = (at) => ranges.some(([from, to]) => from <= at && at <= to);
    const entry = (step, by, does, beside, around = NONE) => {
      // `import { waits as land }`: `land(1)` says it.
      const heads = step.waits.filter((text) => AROUND.test(text));
      const taken = wordsOf(step).flatMap((name) => (takesAt(state, by).get(name) || NONE).map(({ own }) => own).filter((own) => own !== name));
      // `ALL.forEach((what) => waits(what))` is a loop in itself.
      const loops = [...around, ...heads, step.said.slice(0, step.said.lastIndexOf('=>') + 1).join(' ')];
      const values = step.said.some((token) => TURNS.test(token)) ? meanOf(step).filter((token) => LITERAL.test(token)).flatMap(eitherWay) : [];
      const open = openIn(step).filter((name) => !follow(state, by, name, loops, beside, values));
      const wider = withMore(step, [...around.flatMap(tokensOf), ...heads.flatMap(tokensOf).filter((token) => LITERAL.test(token)), ...values], [...taken, ...inText(step.said)]);
      // A call that a running test makes as well is not this one's, nor is what that runs.
      const names = new Set([...step.calls.filter(({ text }) => text === null || !does(text)).map(({ name }) => name), ...wider.names]);
      const runs = { said: wider.said, calls: [...names].map((name) => ({ name })), names: NONE };
      let all = null;
      const far = () => {
        const found = all ? NONE : walk(state, by, [runs], ran);
        all ??= { far: found.map((one) => one.step), near: found.filter(({ alone }) => alone).map((one) => one.step) };
        return all;
      };
      const hides = namesOf(meanOf(step)).filter((name) => open.includes(name) || !step.said.includes(name));
      return { step: wider, open, hides, made: does, names, runs, far, done: isDone(step), text: opens(step, NONE) ? '' : ` ${step.key} ; ${step.full ?? step.key} `, place: () => ({ file: by, line: sayingAt(state, by).lineOf(step.from) }) };
    };
    const own = [
      ...tests.filter(({ open }) => within(open)).flatMap((one) => {
        const around = [one.head.said.join(' '), ...one.gates.filter((text) => AROUND.test(text))];
        // What its function is given: `(t, card = waits(1)) => {`.
        const given = tokensIn(read, one.open + 1, Math.min(...one.steps.map(({ from }) => from), read.close.get(one.open)));
        const head = { ...saidIn(given), said: given, gives: NONE, waits: NONE, key: given.join(' '), from: one.open };
        return [...(one.head.tokens.size > 0 ? [entry(one.head, file, made, NONE)] : NONE), entry(head, file, made, NONE), ...stepsOf(one).map((step) => entry(step, file, made, stepsOf(one), around))];
      }),
      // What a group does by itself, and no test of it.
      ...parts.filter(({ from, names, taken }) => within(from) && names.length === 0 && !taken).flatMap((part) => saidBy(read, part)).map((step) => entry(step, file, made, NONE)),
    ];
    return [...own, ...walk(state, file, own.map(({ runs }) => runs), ran).filter(({ alone }) => alone).map(({ step, file: by, beside }) => entry(step, by, () => false, beside))];
  };
  /**
   * The place of the first that `tells` of a lost step, by the signs of it that it gives, for which a base has none that tells as much: each
   * stands for one, and one that may not be done for none that surely is.
   */
  const leftOf = ({ here, theirs }, tells) => {
    const telling = (some) => some.map((each) => ({ each, by: tells(each) })).filter(({ by }) => by !== null).sort((one, two) => two.by.length - one.by.length);
    const found = telling(here());
    for (const some of found.length > 0 ? theirs() : NONE) {
      const free = telling(some).reverse();
      for (const { each, by } of found) {
        const at = free.findIndex((other) => (other.each.done || !each.done) && by.every((sign) => other.by.includes(sign)));
        if (at < 0) return each.place();
        free.splice(at, 1);
      }
    }
    return null;
  };
  const [all, drives] = [new Map(), new Map()];
  /** The texts that the running tests surely hand to the call `name`, and the words in those. */
  const drivenBy = (name) => held(drives, name, () => {
    const texts = new Set(sayers(name).flatMap(textsIn));
    return { texts, words: new Set([...texts].flatMap((text) => spokenIn(text).own)) };
  });
  /**
   * Gives whether a step under the skip that says `name`, a call which many tests drive, may be the lost `step`: by a text like one of that which no
   * running test hands to the call, or like each where those hand it all of them, or by a name that none of those gives it, as `reverse` in what works a text out.
   */
  const mayBe = (step, name) => {
    const [mine, { texts, words }] = [textsIn(step), drivenBy(name)];
    const own = mine.filter((text) => !texts.has(text) && !COMMON.test(text));
    const like = (some) => (text) => some.some((other) => isLike(text, other, words));
    return (each) => apart(each.step, each.open.filter((open) => handsIn(each.step).has(open)), shared).length > 0
      || (own.length > 0 ? own.some(like(textsIn(each.step).filter((text) => !texts.has(text)))) : mine.every(like(textsIn(each.step))));
  };
  /** The names whose values do not show that a step under the skip says and no running test does beside a name of it: no field is one. */
  const hiddenBy = (each) => {
    const known = (name) => held(drives, `with ${name}`, () => new Set(sayers(name).flatMap((one) => namesOf(meanOf(one)))));
    return each.hides.filter((name) => !wordsOf(each.step).some((word) => known(word).has(name)));
  };
  return ({ surelyRun, sureIn, left }) => {
    const by = held(all, surelyRun, () => {
      const [found, made] = [new Map(), (text) => sureIn(now[0].file, 'texts', text)];
      return { here: () => held(found, 'here', () => now.flatMap(saidAt(made, surelyRun()))), theirs: () => held(found, 'theirs', () => bases.map((places) => places.flatMap(saidAt(made)))) };
    });
    return {
      whereIs: (step, meant = false) => leftOf(by, ({ text }) => ([meant ? step.full : step.key, step.full].some((each) => text.includes(` ${each} `)) ? NONE : null)),
      named: (step, names) => names.map((name) => {
        const tells = step && shared(name) ? mayBe(step, name) : () => true;
        return leftOf(by, (each) => (each.names.has(name) && tells(each) ? NONE : null));
      }).find(Boolean) ?? null,
      inPart: (step, all, more) => {
        const went = apart(step, all, shared);
        return went.length === 0 ? null : leftOf(by, (each) => toldIn(step, went, each, each.far(), () => left(step, went, more)) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
      },
    };
  };
}

/** Weighs an answer over the `states` of an item's tree, by what run-test-went.cjs tells: `seen`, `comesBack`, `allRan`, `cameBack`, `shared`, `apart` and `likeOf`, and `near`, as `walkOver` takes it. */
function weighOver(states, { near, seen, comesBack, allRan, cameBack, shared, apart, sayers, likeOf }) {
  const { fileAt, isProduct } = states;
  const walk = walkOver(states, near);
  /** What the test `one` of a state says and stands behind, `gates`, and what it runs beside the product, as one text. */
  const readOf = ({ one, state }, gates = one.gates) => {
    const steps = [one.head, ...stepsOf(one)];
    return JSON.stringify([one.state, gates, steps.map(({ key }) => key),
      walk(state, one.file, steps).filter(({ file }) => file === one.file || !isProduct(file)).map(({ step: { key }, file }) => [file, key])]);
  };
  const testAt = ({ state, file, open }) => fileAt(state, file).tests.find((one) => one.open === open);
  /** Where a row that is gone stands under the skip that `viewOf` reads: what it says, with a name of a step it was handed to, or null. */
  const rowUnder = (row, viewOf) => {
    const tokens = tokensIn(readCode(row.path), 0, row.path.length);
    const one = testAt(row) ?? { file: row.file, gates: [], hooks: [], steps: [{ ...saidIn(NONE), said: NONE, gives: NONE, waits: NONE, key: '', full: '' }] };
    const steps = stepsOf(one).filter((step) => !idles(step)).map((step) => withMore(step, tokens));
    const went = [...signsOf({ said: tokens })];
    return steps.map((step) => viewOf(one).inPart(step, went, { then: steps })).find(Boolean) ?? null;
  };
  /**
   * What an answer for the skip that stands `now` where the `bases` have it is held against, as `underOver` takes those, with the tests and rows `live` that are gone
   * beside it: `stands`, the first step or row that stands there, with its `place` and its test, `one`, or else `came`, each test a step of which comes back, and
   * `read`, how the tests under the skip read, with `readsOf`, how those by a path in a file that are told as gone do, as they ran and as they stand now.
   */
  return ({ now, bases, live }) => {
    const under = underOver(states, { walk, shared, apart, sayers }, now, bases);
    const views = new Map();
    const viewOf = (one) => held(views, seen(one, true), () => ({ ...seen(one, true), ...under(seen(one, true)), less: new Map(), under: true }));
    for (const { one, state } of allRan()) {
      const back = comesBack({ one, state }, viewOf(one));
      if (back) return { stands: { ...back, one } };
    }
    for (const row of live.filter((each) => each.row !== null)) {
      const place = rowUnder(row, viewOf);
      if (place) return { stands: { step: { key: row.path }, place, one: row } };
    }
    const came = cameBack(Infinity);
    const [{ file, ranges }] = now;
    // What stands before the test put back is no part of it: another test there may change.
    const read = fileAt('', file).tests.filter(({ open }) => ranges.some(([from, to]) => from <= open && open <= to)).map((one) => [one.path, readOf({ one, state: '' }, one.gates.filter((text) => AROUND.test(text)))]);
    const every = [...live, ...came.map(({ one: { path, open, file: by }, state }) => ({ state, file: by, path, open }))];
    const readsOf = (by, path) => {
      const then = every.filter((each) => each.file === by && each.path === path).map((each) => ({ one: testAt(each), state: each.state })).filter(({ one }) => one);
      const left = new Set(then.flatMap(({ one }) => fileAt('', by).by.get(one.path) || likeOf(one)));
      return [then.map((each) => readOf(each)), [...left].map((one) => readOf({ one, state: '' }))].map((some) => [...new Set(some)].sort());
    };
    return { came, read, readsOf };
  };
}

module.exports = { weighOver };
