'use strict';

/**
 * What a test lost of what it did in a state of the files of an item (run-test-under.cjs), by what the tests in its place do now, themselves and
 * through the functions they surely call (run-test-done.cjs).
 *
 * A step is lost where none of those says it any more, in its words or in what they mean, or where it stands behind something new: a condition,
 * a loop or an early end that it did not stand behind before. What stands in other words around it, or asks for something that is another now, does
 * not show whether it is lost. Nor is a step lost that as many running tests of the file do as did. Of a test that is gone, with nothing in its place, that
 * is each that a running test does.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { idOf } = require('./run-test-done.cjs');
const { MAY, NOT, OTHER, SURE, aroundOf, asksIn, endsTest, handedTo, kindOf, paramsOf, skipsBy } = require('./run-test-behind.cjs');
const { OFF } = require('./run-test-calls.cjs');
const { LITERAL, tokensOf } = require('./run-test-followed.cjs');
const { askedIn, noMore, partsIn, saysAll } = require('./run-test-often.cjs');
const { givenOver } = require('./run-test-overs.cjs');
const { groupBy, held, heldIn, opens, wordsOf } = require('./run-test-states.cjs');
const { weigh } = require('./run-test-steps.cjs');
const { NAME, WORD, isBlock, nextAt, pairsOf, saidIn, statementsIn, tokensIn } = require('./run-test-tokens.cjs');
const { allIn } = require('./run-test-values.cjs');

const NONE = [];
/** The head of a hook that runs for each test. */
const HOOK = /^(?:(?:test|it) \. )?(?:before|after)(?:Each|All)? \(/;
const bare = (text) => text.replace(/ changed$/, '');
/** Whether the text of a step says `form` by itself, and not of another thing, `desk . opens ( shop )`: where that begins, or -1. */
const placeIn = (text, form) => {
  const [said, asked] = [` ${text} `, ` ${form} `];
  for (let at = said.indexOf(asked); at >= 0; at = said.indexOf(asked, at + 1)) if (!/ \??\.$/.test(said.slice(0, at))) return at;
  return -1;
};
const [LANGUAGE, shown] = [new Set(Object.getOwnPropertyNames(globalThis)), new WeakMap()];
/** How many ways down are kept with all that stands on them. */
const MANY = 2000;
/** By this a pair of numbers is one. */
const FAR = 2 ** 26;
/** Whether tokens only give a name a list, an object or a number that says nothing by itself: `const rows = [ ]` and `let count = 0`. */
const isBare = (tokens) => /^(?:const|let|var)$/.test(tokens[0]) && tokens.includes('=') && tokens.slice(tokens.indexOf('=') + 1).every((token) => /^(?:[-+[\](){},.]|\d.*|''|true|false|null|undefined)$/.test(token));
/**
 * The names that a text which a step waits for gives something, or null where it gives none: `const page = opens ( )`, `page from './desk'` and
 * `function opens (`.
 */
const givenIn = (text) => {
  const tokens = tokensOf(text);
  if (/^(?:async )?(?:function|class) /.test(text)) return tokens.filter((token) => NAME.test(token) && !WORD.test(token)).slice(0, 1);
  const end = tokens.includes('from') ? tokens.indexOf('from') : tokens.lastIndexOf('=');
  return end < 0 ? null : tokens.slice(0, end).filter((token) => NAME.test(token) && !WORD.test(token));
};
/** Each part of `tokens` between `by`, `&&` or `||`, by itself: `( wide && open )` asks two things, and `wide || open` one. */
const partsBy = (tokens, by) => {
  const [pairs, parts] = [pairsOf(tokens), [[]]];
  if (tokens[0] === '(' && pairs.get(0) === tokens.length - 1) return partsBy(tokens.slice(1, -1), by);
  for (let at = 0; at < tokens.length; at += 1) {
    if (/^(?:\?\??|=>|,)$/.test(tokens[at]) || (by === '&&' && tokens[at] === '||')) return [tokens];
    const to = Math.max(at, pairs.get(at) ?? at);
    if (tokens[at] === by) parts.push([]); else parts[parts.length - 1].push(...tokens.slice(at, to + 1));
    at = to;
  }
  return parts.length === 1 ? parts : parts.filter((part) => part.length > 0).flatMap((part) => partsBy(part, by));
};
/**
 * The text of a head as one for each thing it asks, also behind an `else`: one more of those is new, and the same in another order are not. What
 * leaves, `if (!wide || !open) return`, asks as many as `if (wide && open) {`.
 */
const headsOf = (text) => {
  const tokens = tokensOf(text);
  const pairs = pairsOf(tokens);
  const [to, leaves] = [tokens.length - 2, tokens[0] === 'if' && /^(?:return|break|continue)$/.test(tokens[pairs.get(1) + (tokens[pairs.get(1) + 1] === '{' ? 2 : 1)])];
  const [open, end] = leaves ? [1, pairs.get(1)] : [pairs.get(to), to];
  if (!(leaves || (tokens[to + 1] === '{' && tokens[to] === ')')) || !/^(?:if|while)$/.test(tokens[open - 1] ?? '')) return [text];
  return partsBy(tokens.slice(open + 1, end), leaves ? '||' : '&&').map((part) => [...tokens.slice(0, open + 1), ...part, ...tokens.slice(end)].join(' '));
};
/** What never lets a step behind it be done. */
const NEVER = /(?:^|else )(?:if|while) \( (?:false|0|null|undefined|! true) \) \{$|^return(?: |$)|^(?:throw|process \. (?:exit|abort)) |^for \( .* of \[ \] \) \{$/;
/** A step that only sets a time or waits for one, `test . setTimeout ( 60000 )`. */
const TIMES = /^(?:[\w$]+ \??\. )+(?:setTimeout|setDefaultTimeout|slow|waitForTimeout) \( [^()]*\)$/;
/** A step that takes something of a file, `const { checks } = await import('./checks')`: what is done with it are other steps, and what that file does by itself. */
const TAKING = /^(?:(?:const|let|var) [^=]+ = )?(?:import|require) \( '[^']*' \)(?: \. [\w$]+)*$/;
/** Whether a step does no more than that, or hands back a thing by its name, `return page`. */
const isIdle = ({ said = NONE, key, gives = NONE }) => TIMES.test(key) || (TAKING.test(key) && (gives.length > 0 || /^(?:const|let|var) /.test(key))) || (said[0] === 'return' && said.slice(1).every((token) => /^(?:[\w$]+|\??\.)$/.test(token)));
/** A step of which many tests have one that is as good: what takes a thing apart, and how many checks there are. */
const SLIGHT = /^(?:const|let|var) [{[] [^=]*[}\]] = [\w$]+(?: \??\. [\w$]+)*$|^expect \. (?:assertions|hasAssertions) \(/;
/**
 * Whether an entry of what a test does tells it from any other code: a value or a name of the project is in it, and it neither hands back a list of
 * names nor gives a name a bare value.
 */
const tells = (entry) => held(shown, entry, () => !isBare(entry.tokens) && !isIdle(entry.step) && (entry.tokens.some((token) => LITERAL.test(token)) || (entry.tokens.some((token) => /^[(=]$/.test(token))
  && (entry.mean.some((token) => LITERAL.test(token)) || entry.tokens.some((token, at) => NAME.test(token) && !WORD.test(token) && !LANGUAGE.has(token) && !/^\??\.$/.test(entry.tokens[at - 1] || ''))))));
/**
 * Whether what `now` says may be what `was` says, by their tokens, though in part by what shows no value: `clicks ( page , t ( 'all' ) )` for
 * `clicks ( page , 'All' )`, on another thing, or with more that is given. Two values that differ are not. `inner` is set for what is given to the
 * same call.
 */
function mayMean(now, was, inner = false) {
  if (now.join(' ') === was.join(' ')) return true;
  const values = [now, was].filter((tokens) => tokens.length > 0 && tokens.every((token) => LITERAL.test(token) || /^(?:[-+[\](){},:]|true|false|null)$/.test(token)));
  if (values.length === 2) return false;
  const [open, to] = [now, was].map((tokens) => tokens.indexOf('('));
  if (open < 1 || to < 1 || now.slice(0, open).join(' ') !== was.slice(0, to).join(' ')) return inner;
  const [is, had] = [now.slice(open), was.slice(to)].map(partsIn);
  return had.parts.every((part, at) => is.parts[at] && mayMean(is.parts[at], part, true)) && (is.rest === had.rest || mayMean(tokensOf(is.rest), tokensOf(had.rest)));
}

/** Where the arrow stands of the function that `tokens` give a name, or their last place where they have none. */
function arrowOf(tokens) {
  const pairs = pairsOf(tokens);
  let at = 0;
  while (at < tokens.length - 1 && tokens[at] !== '=>') at = (pairs.get(at) > at ? pairs.get(at) : at) + 1;
  return at;
}
/** The brackets that nothing in `tokens` closes, by their places. */
const openOf = (tokens) => ((pairs) => tokens.flatMap((token, at) => (/^[([{]$/.test(token) && !pairs.has(at) ? [at] : NONE)))(pairsOf(tokens));
/** Whether what stands behind `text` is surely done: it is no condition, and no function but one that a runner is handed, `test . step ( 'it' , ( ) => {`. */
const isDone = (text) => {
  const head = tokensOf(text).slice(0, -1);
  return kindOf(text) === NOT && (!/(?:=>|\)) \{$/.test(text) || head[openOf(head).pop()] === '(');
};
/** Whether a statement surely calls the function `name` that it is given: it stands in no block there, and what stands around that call is surely done. */
const runsBy = (tokens, name) => tokens.some((token, at) => {
  if (token !== name || tokens[at + 1] !== '(' || /^\??\.$/.test(tokens[at - 1] || '')) return false;
  // `{ all : act ( ) }` is no block.
  if (openOf(tokens.slice(0, at)).some((open) => tokens[open] === '{' && !/^(?:[(,=:[]|return)$/.test(tokens[open - 1] || ''))) return false;
  return aroundOf(tokens, at, pairsOf(tokens).get(at + 1) ?? tokens.length, NONE).every(isDone);
});

/** Whether a statement gives `name` something else, `if ( CI ) act = ( ) => { }`, so that a call by it says nothing. `act ??= ...` leaves what was given. */
const givesTo = (tokens, name) => tokens.some((token, at) => token === name && /^(?:&& ?)?=$/.test(tokens.slice(at + 1, at + (tokens[at + 1] === '&&' ? 3 : 2)).join(' ')) && !/^\??\.$/.test(tokens[at - 1] || ''));

/** Gives of the `entries` of what tests do those that may say what a lost one did: they have the word of one of its forms that the fewest have. */
function mayBeSaid(entries) {
  const by = new Map();
  for (const entry of entries) for (const word of new Set([...entry.words, entry.full].flatMap((said) => said.split(' ')))) held(by, word, () => []).push(entry);
  const having = (form) => form.split(' ').map((word) => by.get(word) || NONE).reduce((least, some) => (some.length < least.length ? some : least));
  return ({ words, full }) => [...new Set([...words, full].flatMap(having))];
}

/** Tells it over the states of an item's tree, by what is followed there, and by what of run-test-went.cjs tells what a test is now: `heirsOf`, `heldAt` and `turnedIn`. */
function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, standsAt }, { heirsOf, heldAt, near: helpers, turnedIn }) {
  const { load, sayingAt, fileAt, ownAt, takesAt, testsAt } = states;
  const [exacts, kinds, crowds, worded, theirs, counts, overs, fresh, sayings, news, waiting, turns, lists, numbers, askers, asking, texts, shuts, crowded] = Array.from({ length: 19 }, () => new Map());
  /**
   * What the function says that `step` of `file` is the head of, one by one, since a call by a name that only waits for one, `await act()`, is no step of
   * it, and whether it is what that function `does` itself, and not one that it hands back, `( name , act ) => async ( ) => {`.
   */
  const bodyIn = (file, step) => {
    const { read } = sayingAt('', file);
    const { text, close } = read;
    let [open, does] = [step.from, true];
    for (; open < text.length && !(text[open] === '{' && close.has(open) && isBlock(text, open)); open = (close.get(open) ?? open) + 1) {
      // The arrow of a type stands before the `=` of the function.
      if (text.startsWith('=>', open)) [open, does] = [open + 1, does && text[nextAt(text, open + 2)] === '{'];
      else if (text[open] === '=') does = true;
    }
    return { does, body: open >= text.length || !/\{ \}$/.test(step.key) ? NONE : statementsIn(read, open + 1, close.get(open)).map(([from, to]) => tokensIn(read, from, to)) };
  };
  /** How surely a function that a step hands to the call `name`, as `at` of what it gives that, is run no more than now: one of a package may do so later. */
  const runsNot = (file, name, at) => {
    const said = [name, '(', ')'];
    const steps = leadsTo('', file, { ...saidIn(said), said, gives: NONE, waits: NONE, key: '' }, NONE, () => false).flatMap(([by, own]) => (ownAt('', by).get(own) || NONE).map((step) => ({ step, by })));
    if (steps.length === 0) return MAY;
    const [{ step: { head, said: first } }] = steps;
    const heading = head ? tokensOf(head) : first;
    const arrow = arrowOf(heading);
    const [param] = paramsOf(heading.slice(0, arrow + 1).join(' '))[at] ?? NONE;
    const using = steps.filter(({ step }) => !opens(step, NONE)).map(({ step }) => ({ ...step, own: step.head ? step.said : step.said.slice(arrowOf(step.said) + 1) })).filter(({ own }) => allIn(own).includes(param));
    // A generator does nothing by its call. One that stands in its head, `act = function* () {}`, makes it none.
    const isAnother = heading.some((token, place) => token === '*' && heading[place - 1] === 'function' && openOf(heading.slice(0, place)).length === 0) || using.some(({ said: tokens }) => givesTo(tokens, param));
    // What a function that is handed back does, `( name , act ) => async ( ) => {`, is not done by the call itself.
    if (!isAnother && (!head || arrow >= heading.length - 2) && using.some(({ own, waits }) => runsBy(own, param) && waits.every((text) => text === head || isDone(text)))) return NOT;
    const bodies = param && saidIn([param]).tokens.size === 0 ? steps.filter(({ step }) => !step.head).map(({ step, by }) => ({ by, ...bodyIn(by, step) })) : NONE;
    const isRun = ({ by, does, body }) => {
      const [at, { enders }] = [body.findIndex((tokens) => runsBy(tokens, param)), fileAt('', by).read];
      return does && !isAnother && !body.some((tokens) => givesTo(tokens, param)) && at >= 0 && body.slice(0, at).every((tokens) => !tokens.some((token) => enders?.has(token)) && hinders({ text: tokens.join(' '), file: by, rows: null }) === NOT);
    };
    return bodies.some(isRun) ? NOT : using.length > 0 || bodies.some(({ body }) => allIn(body.flat()).includes(param)) ? MAY : SURE;
  };
  /** How surely what an entry stands behind may keep it from being done. */
  const hinders = ({ text, file, rows }) => {
    const kind = kindOf(text);
    if (kind === MAY) return held(kinds, `${file}\n${text}`, () => { const { name, at } = handedTo(text) ?? {}; return name ? runsNot(file, name, at) : MAY; });
    if (kind !== null) return kind;
    if (rows !== null) return rows.length > 0 ? NOT : SURE;
    return held(kinds, `${file}\n${text}`, () => {
      const tokens = tokensOf(text);
      if (/[({]$/.test(text)) return MAY;
      const called = walk('', file, [{ ...saidIn(tokens), said: tokens, gives: NONE, waits: NONE, key: text }], null, undefined, true);
      if (called.some(({ step }) => endsTest(step.said))) return SURE;
      const isGiven = (by) => (name) => ownAt('', by).has(name) || takesAt('', by).has(name);
      return Math.max(skipsBy(tokens, isGiven(file)), ...called.map((one) => Math.min(MAY, skipsBy(one.step.said, isGiven(one.file)))));
    });
  };
  /** Whether a function by `name` of `file` is given another way further down in it than it was in a state: that is not what it says. */
  const isOver = (state, file, name) => name !== null && name !== '' && held(heldIn(overs, state, file, () => new Map()), name, () => givenOver(...[state, ''].map((each) => ownAt(each, file).get('') || NONE), name));
  /** How surely a condition `text` that stood there `before` keeps a step so by the values that are given to it now. */
  const turned = ({ text, given }, before) => {
    const isOther = (name) => given.get(name) !== before.given.get(name) && given.get(name)?.join(' ') !== before.given.get(name)?.join(' ');
    const others = given === before.given || given.size + before.given.size === 0 ? NONE : tokensOf(text).filter(isOther);
    return others.length === 0 ? NOT : others.some((name) => held(askers, text, () => asksIn(text)).has(name)) ? MAY : OTHER;
  };
  /** What `find` gives for two things, by a `file` of a state now, found once: most entries stand behind the same as many others. */
  const heldBy = (all, now, was, state, file, find) => held(held(heldIn(all, state, file, () => new Map()), now, () => new Map()), was, find);
  /** What stands in `behind` of an entry, by each text once. That is much for all of them, so it is kept for the last ones that were asked. */
  const standsIn = (behind) => {
    if (texts.size > MANY) texts.clear();
    return held(texts, behind, () => new Map(behind.all().map((each) => [bare(each.text), each])));
  };
  /** How surely something new, or what is given another value, stands in `behind` beside what stood in `before`. */
  const newIn = (behind, before) => {
    const had = standsIn(before);
    let [most, many] = [NOT, 1];
    for (const [text, each] of standsIn(behind)) {
      const one = had.get(text);
      const by = one ? turned(each, one) : SURE;
      // What stood there as it does is most of it.
      if (by > most) [most, many] = [Math.max(most, Math.min(by, hinders(each))), many + 1];
      if (most === SURE) break;
    }
    weigh(load, many);
    return most;
  };
  /** What stands in `behind` and asks for something, which may be another now. */
  const askersIn = (behind) => {
    if (asking.size > MANY) asking.clear();
    return held(asking, behind, () => [...standsIn(behind)].filter(([, each]) => asksWhat(each.step)));
  };
  /** How surely the entry `now` stands behind something that `was` of a state did not. */
  const behindNew = (now, was, state) => {
    if (isOver(state, now.file, now.name)) return SURE;
    const [found, had] = [held(news, idOf(now.behind) * FAR + idOf(was.behind), () => newIn(now.behind, was.behind)), standsIn(was.behind)];
    // What the step asks itself is told below.
    const isMore = ([text, each]) => each.step !== now.step && had.has(text) && isTurned(each, had.get(text), state) && hinders(each) >= MAY;
    const most = found < MAY && askersIn(now.behind).some(isMore) ? MAY : found;
    if (most >= MAY || now.file !== was.file || now.name !== was.name) return most;
    return heldBy(held(waiting, was.behind, () => new Map()), now.step, was.step, state, now.file, () => {
      const waits = asksFor(now, was, had);
      return !noMore(waits, was.step.waits, heldAt(state, now.file), askedIn(now.step, true), true) || isTurned(now, was, state) ? MAY : NOT;
    }) === MAY ? MAY : most;
  };
  /**
   * What an entry waits for but what is new there, keeps nothing from being done, and gives no name that it asks for: `test.step('it', async () => {` and
   * `page.route(ADS, (route) => route.abort())`. What gives a name that it only hands on is told of a step with a condition alone.
   */
  const asksFor = ({ step, file }, was, had) => {
    const [asked, kept] = [new Set(was.step.sure ? [...step.calls.map(({ name }) => name), ...askedIn(step, true)] : wordsOf(step)), new Set()];
    const texts = step.waits.filter((text) => had.has(bare(text)) || !/[({]$/.test(text));
    for (let size = -1; size !== kept.size;) {
      size = kept.size;
      for (const text of texts.filter((each) => !kept.has(each))) {
        const given = givenIn(text);
        if (!had.has(bare(text)) && !(given ? given.some((name) => asked.has(name)) : hinders({ text, file, rows: null }) !== NOT)) continue;
        kept.add(text);
        tokensOf(text).filter((token) => NAME.test(token) && !WORD.test(token)).forEach((token) => asked.add(token));
      }
    }
    return texts.filter((text) => kept.has(text));
  };
  /** Whether a condition of a step asks for something that is another now. */
  const asksWhat = (step) => step.waits?.length + askedIn(step, true).length > 0;
  const isTurned = (now, was, state) => asksWhat(now.step)
    && heldBy(turns, now.step, was.step, state, now.file, () => turnedIn(state, [now.file], [was.step], [now.step]) !== null);

  /** What the tests of a file do in a state: each entry once, since most is what many do by the same helpers, with the tests that do it, `testsOf`, and those that say a text, `by`. */
  const crowdAt = (state, file) => heldIn(crowds, state, file, () => {
    const [testsOf, by] = [new Map(), new Map()];
    for (const one of fileAt(state, file).tests) for (const entry of new Set(doneBy({ one, state }))) held(testsOf, entry, () => []).push(one);
    for (const entry of testsOf.keys()) for (const said of new Set([...entry.words, entry.full])) held(by, said, () => []).push(entry);
    return { testsOf, by };
  });
  /** Gives of the entries of the tests of a file now those that may say a form of a step. */
  const sayingIn = (file) => held(worded, file, () => mayBeSaid([...crowdAt('', file).testsOf.keys()]));
  /** What stands around `form` in the `text` of an entry that says it from `at` on. */
  const aroundIn = (now, text, at, form) => {
    const from = tokensOf(text.slice(0, at)).length;
    return aroundOf(tokensOf(text), from, from + tokensOf(form).length - 1, now.beside);
  };
  /** How surely the entry `now` does not do `was` of a state, or null where it says no such thing. */
  const lacks = (now, was, state) => {
    if (was.key[0] === '{' && saysAll(was, now)) return behindNew(now, was, state);
    let least = null;
    for (const [text, form] of [...now.words.flatMap((text) => was.words.map((form) => [text, form])), [now.full, was.full]]) {
      // What a name in it means is said where that is given.
      const at = text === form ? 0 : now.words.includes(text) ? placeIn(text, form) : -1;
      if (at < 0) continue;
      const more = text === form ? NOT : Math.max(NOT, ...aroundIn(now, text, at, form).map((head) => hinders({ text: head, file: now.file, rows: null })));
      least = Math.min(least ?? SURE, Math.max(more, behindNew(now, was, state)));
      if (least === NOT) return NOT;
    }
    return least;
  };
  /** The entries of the tests of `file` now that may say `was` of a state. */
  const mayIn = (file, was) => {
    const some = was.key[0] === '{' ? [...crowdAt('', file).testsOf.keys()] : sayingIn(file)(was);
    weigh(load, some.length);
    return some;
  };
  const numberOf = (text) => held(numbers, text, () => numbers.size);
  /** A number for the texts of what stands in `behind`, which lists of the same ones have in common. */
  const textIn = (behind) => held(lists, behind, () => numberOf([...new Set(behind.all().map(({ text }) => `#${numberOf(bare(text))}`))].join(' ')));
  const ownOf = (one) => ((all) => held(exacts, all, () => ({ by: groupBy(all, ({ key }) => key), own: new Set(all) })))(doneBy({ one, state: '' }));
  /** Whether the test `one` of now does `was` of a state as it did, behind the same: most is so, and this is told at once. */
  const doesStill = (one, was, state) => (ownOf(one).by.get(was.key) || NONE).some((now) => textIn(now.behind) === textIn(was.behind) && lacks(now, was, state) === NOT);
  /** How surely it does that no more. */
  const goneFrom = (one, was, state) => {
    const { by, own } = ownOf(one);
    let least = SURE;
    for (const some of [() => by.get(was.key) || NONE, () => mayIn(one.file, was).filter((now) => own.has(now))]) {
      for (const now of some()) {
        least = Math.min(least, lacks(now, was, state) ?? SURE);
        if (least === NOT) return NOT;
      }
    }
    return least;
  };

  /**
   * Whether the test `now`, which runs in the place of one of a state, may do `was` of that in a step it did not have, though that does not show:
   * `clicks(page, t('all'))`.
   */
  const mayDo = (now, was, each) => held(held(fresh, each.one, () => new Map()), `${each.state}\n${now.file}\n${now.open}`, () => {
    const had = new Set(doneBy(each).map(({ key }) => key));
    return groupBy(doneBy({ one: now, state: '' }).filter(({ key }) => !had.has(key)), ({ key }) => key.split(' ( ')[0]);
  }).get(was.key.split(' ( ')[0])?.filter((entry) => mayMean(...[entry, was].map(({ full }) => tokensOf(full)))).reduce((least, entry) => {
    const isSame = entry.name !== null && entry.file === was.file && entry.name === was.name;
    return Math.min(least, Math.max(behindNew(entry, was, each.state), isSame ? OTHER : MAY));
  }, SURE) ?? SURE;

  /** What surely keeps a test of now from running, each by its text. */
  const shutBy = (now) => held(shuts, now, () => standsAt({ one: now, state: '' }).filter((each) => hinders(each) === SURE).map(({ text }) => bare(text)));
  /** Whether a test runs now as surely as `one` of a state did. */
  const runsAs = (now, one) => now.state < OFF && (now.state === 0 || one.state !== 0) && shutBy(now).every((shut) => one.gates.some((text) => bare(text) === shut));
  /** All that a running test says now, in its words and in what those mean. */
  const saidBy = (one) => held(sayings, one, () => new Set(doneBy({ one, state: '' }).flatMap(({ words, full }) => [...words, full])));
  const isSaid = (one, was) => [...was.words, was.full].some((form) => saidBy(one).has(form));
  /** The running tests that none stood as in a state: what `one` did may be there now. */
  const newBeside = ({ one, state }) => testsAt('').filter((now) => !fileAt(state, now.file).by.has(now.path) && runsAs(now, one));
  /**
   * The tests that are in the place of `one` now and run: each by its path, or else what it is told to run on as, or a test by that path in another
   * file, or one that is new and says most of what it did itself.
   */
  const placeOf = ({ one, state }) => held(held(theirs, one, () => new Map()), state, () => {
    const many = fileAt('', one.file).by.get(one.path) || NONE;
    // A test that stood beside it by its title is in no place but its own.
    const stood = fileAt(state, one.file).by;
    const near = (many.some((now) => runsAs(now, one)) ? many : heirsOf(one)).filter((now) => (now.path === one.path || !stood.has(now.path)) && runsAs(now, one));
    const same = near.length > 0 || one.title === null ? near : testsAt('').filter((now) => now.file !== one.file && now.path === one.path && runsAs(now, one));
    if (same.length > 0) return { some: same, many: many.length > 1 };
    const own = doneBy({ one, state }).filter((was) => was.name === null && tells(was));
    return { some: newBeside({ one, state }).filter((now) => own.filter((was) => isSaid(now, was)).length * 2 > own.length), many: false };
  });
  /** The tests of a file in a state that did `was` there. */
  const didIt = (was, file, state) => held(heldIn(crowded, state, file, () => new Map()), was, () => {
    const { by, testsOf } = crowdAt(state, file);
    return new Set([...was.words, was.full].flatMap((said) => by.get(said) || NONE).flatMap((entry) => testsOf.get(entry)).filter((each) => each.state < OFF));
  });
  /** Whether a running test of a file surely does now what a text says. */
  const isDoneNow = (file, text) => {
    const { by, testsOf } = crowdAt('', file);
    return (by.get(text) || NONE).some((entry) => testsOf.get(entry).some((one) => one.state === 0) && entry.behind.all().every((each) => hinders(each) === NOT));
  };
  /** How many tests of its file do `was` of the test `one`: `then`, in its state, and `now`, as surely, which are counted up to that many. */
  const timesOf = (was, { one, state }) => held(held(counts, was, () => new Map()), JSON.stringify([state, one.file, one.state, one.gates]), () => {
    const then = didIt(was, one.file, state);
    const now = new Set();
    for (const entry of mayIn(one.file, was)) {
      if (now.size >= Math.max(1, then.size)) break;
      const others = crowdAt('', one.file).testsOf.get(entry).filter((each) => !now.has(each) && runsAs(each, one));
      if (others.length > 0 && (lacks(entry, was, state) ?? SURE) < MAY) others.forEach((each) => now.add(each));
    }
    return { then: then.size, now: now.size };
  });

  /**
   * Whether `was`, that the test `one` says no more though it runs on, is a step that its file still holds: two at least of the running tests that did it
   * there surely do it still, each under its own title, and those are half of them. Of two by one title that is as many as do it now.
   */
  const isKept = (was, { one, state }) => {
    const { by } = fileAt('', one.file);
    if (!(by.get(one.path) || NONE).some((now) => runsAs(now, one))) return false;
    const then = didIt(was, one.file, state);
    const still = [...groupBy([...then], ({ path }) => path)].reduce((many, [path, some]) => many + Math.min(some.length, (by.get(path) || NONE).filter((now) => goneFrom(now, was, state) === NOT).length), 0);
    return still > 1 && still * 2 >= then.size;
  };

  /** What the hooks do that stand in a file with no test, which a runner may be told to run before each. */
  const hooked = () => held(crowds, 'hooked', () => helpers.flatMap((file) => doneIn('', file, (ownAt('', file).get('') || NONE).filter((step) => step.waits.some((text) => HOOK.test(text))))));
  /** Whether a test of another file stood in a third one: that moved by itself, and stands for no other test. */
  const stoodAway = ({ one, state }, now) => testsAt(state).some(({ path, file }) => path === now.path && file !== one.file);
  /** Whether `was` of a test is done where nothing shows that it stands for that: in a new test of another file, or in such a hook. */
  const isElsewhere = (was, each) => newBeside(each).some((now) => now.file !== each.one.file && isSaid(now, was) && !stoodAway(each, now) && goneFrom(now, was, each.state) !== SURE) || hooked().some((now) => lacks(now, was, each.state) !== null);

  /** What surely keeps the entry `now` from being done, each thing by its text: what it stands behind, and what stands around `was` in its own words. */
  const shutsIn = (now, was) => {
    // What a name in it means says the same once more, by other words.
    const [text, form] = [...now.words.flatMap((one) => was.words.map((other) => [one, other])), [now.full, was.full]].find(([one, other]) => placeIn(one, other) >= 0) ?? [now.full, now.full];
    const around = (text === form ? NONE : aroundIn(now, text, placeIn(text, form), form)).map((head) => ({ text: head, file: now.file, rows: null }));
    return new Set([...standsIn(now.behind).values(), ...around].filter((each) => hinders(each) === SURE).flatMap((each) => headsOf(bare(each.text))));
  };
  /**
   * Whether the test `one` of now still says `was` of a state where that stood, behind something new that surely keeps it from being done, wherever it says
   * it: `if (wide) land(); else land();` has nothing that both stand behind. One condition in the place of another is another way to say it, unless it never holds.
   */
  const isShutIn = (one, was, state) => {
    const { by, own } = ownOf(one);
    const nows = [...new Set([...(by.get(was.key) || NONE), ...mayIn(one.file, was).filter((now) => own.has(now))])].filter((now) => now.file === was.file && now.name === was.name && lacks(now, was, state) === SURE);
    if (nows.length === 0 || isOver(state, was.file, was.name)) return nows.length > 0;
    const [had, shuts] = [shutsIn(was, was), nows.map((now) => shutsIn(now, was))];
    const more = [...shuts[0]].filter((text) => !had.has(text) && shuts.every((some) => some.has(text)));
    return more.some((text) => NEVER.test(text)) || more.length > [...had].filter((text) => !shuts.some((some) => some.has(text))).length;
  };

  /**
   * What the test `one` of a state may have lost: each entry of what it did, `was`, with what tells more of it where that is asked: `stays`, whether it is
   * done there as it was, `isLost`, `gone`, how surely what stands in its place says it no more, and `sure`, the same with what the other tests of its
   * file do. `isKept` tells that enough of those do it still, and `isShut` that it stands in its place in the same words, behind something new that keeps it
   * from being done: that is no other way to say it. `isOther` tells a step that a helper does with another value now, which is no loss by itself. A condition of a helper that asks it of another value is what the call of that says, which
   * is lost itself.
   */
  const lostBy = (each) => doneBy(each).filter(tells).map((was) => {
    const [{ some, many }, isOwn] = [placeOf(each), was.name === null];
    const { gives = NONE, said = NONE } = was.step;
    let [least, isAway] = [null, null];
    const away = () => (isAway ??= isElsewhere(was, each));
    const goneNow = () => {
      const now = Math.min(SURE, ...some.map((one) => goneFrom(one, was, each.state)));
      const most = SLIGHT.test([...gives, ...(gives.length > 0 ? ['='] : NONE), ...said].join(' ')) ? MAY : SURE;
      return Math.min(most, now === SURE ? Math.min(SURE, ...some.map((one) => mayDo(one, was, each))) : now);
    };
    const found = () => (least ??= goneNow());
    const gone = () => (found() !== OTHER ? found() : isOwn ? MAY : NOT);
    return { was, gone, stays: () => !many && some.some((one) => doesStill(one, was, each.state)), isLost: () => gone() !== NOT || many, sure: () => {
      const { then, now: still } = timesOf(was, each);
      if (still === 0) return gone() === MAY || away() ? MAY : SURE;
      // Another test that says it as well by now does not stand in the place of this one.
      if (still >= then) return some.length > 0 && isOwn && gone() === SURE ? MAY : NOT;
      return some.length === 0 ? NOT : isOwn ? gone() || SURE : MAY;
    }, fewer: () => { const { then, now: still } = timesOf(was, each); return some.length === 0 && isOwn && still < then && !away(); }, isKept: () => isKept(was, each),
    isOther: () => !isOwn && found() === OTHER, isShut: () => gone() === SURE && some.some((one) => isShutIn(one, was, each.state)) };
  });
  /**
   * Whether what stands at `found` under a skip tells nothing of the lost entry `was` of a helper: it is that same step of it, and the tests in the
   * place of the one that lost it do that as well, behind something new there that `found` stands behind too, by the same values.
   */
  const isBehindSame = (each, was, found) => was.name !== null && found.file === was.file && found.name === was.name && placeOf(each).some.some((one) => doneBy({ one, state: '' }).some((now) => {
    if (now.file !== was.file || now.name !== was.name || now.step.key !== found.step.key) return false;
    const [had, stands] = [was, found].map(({ behind }) => standsIn(behind));
    const heads = [...standsIn(now.behind).values()].filter((head) => !had.has(bare(head.text)) && hinders(head) !== NOT);
    return heads.length > 0 && heads.every(({ text, given }) => stands.has(bare(text)) && tokensOf(text).every((token) => given.get(token)?.join(' ') === stands.get(bare(text)).given.get(token)?.join(' ')));
  }));
  return { hinders, isBehindSame, isDoneNow, lostBy, placeOf };
}

/** Whether a head `text` is a condition that may hold: `if (wide) {`, and no `if (false) {`. */
const mayHold = (text) => /(?:^|else )(?:if|while) \(/.test(text) && !headsOf(bare(text)).some((each) => NEVER.test(each));

module.exports = { bare, lostOver, mayBeSaid, mayHold, mayMean, placeIn, tells };
