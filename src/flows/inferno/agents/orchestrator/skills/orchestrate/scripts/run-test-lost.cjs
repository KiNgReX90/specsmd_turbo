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

const { MAY, NOT, OTHER, SURE, aroundOf, asksIn, endsTest, handedTo, kindOf, paramsOf, skipsBy } = require('./run-test-behind.cjs');
const { OFF } = require('./run-test-calls.cjs');
const { LITERAL, tokensOf } = require('./run-test-followed.cjs');
const { askedIn, noMore, partsIn, saysAll } = require('./run-test-often.cjs');
const { givenOver } = require('./run-test-overs.cjs');
const { groupBy, held, heldIn, opens, wordsOf } = require('./run-test-states.cjs');
const { weigh } = require('./run-test-steps.cjs');
const { NAME, WORD, saidIn } = require('./run-test-tokens.cjs');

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
const [LANGUAGE, shown, texts] = [new Set(Object.getOwnPropertyNames(globalThis)), new WeakMap(), new WeakMap()];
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
/** A step that only sets a time or waits for one, `test . setTimeout ( 60000 )`. */
const TIMES = /^(?:[\w$]+ \??\. )+(?:setTimeout|setDefaultTimeout|slow|waitForTimeout) \( [^()]*\)$/;
/** Whether a step does no more than that, or hands back a thing by its name, `return page`. */
const isIdle = ({ said = NONE, key }) => TIMES.test(key) || (said[0] === 'return' && said.slice(1).every((token) => /^(?:[\w$]+|\??\.)$/.test(token)));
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
/** What an entry stands behind, each text once. */
const standsBehind = (entry) => held(texts, entry.behind, () => new Map(entry.behind.map((each) => [bare(each.text), each])));

/** Tells it over the states of an item's tree, by what is followed there, and by what of run-test-went.cjs tells what a test is now: `heirsOf`, `heldAt` and `turnedIn`. */
function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, spread, standsAt }, { heirsOf, heldAt, near: helpers, turnedIn }) {
  const { load, fileAt, ownAt, takesAt, testsAt } = states;
  const [exacts, kinds, crowds, worded, theirs, counts, overs, verdicts, fresh, sayings] = [new WeakMap(), new Map(), new Map(), new Map(), new WeakMap(), new Map(), new Map(), new WeakMap(), new WeakMap(), new WeakMap()];
  /** How surely a function that a step hands to the call `name`, as `at` of what it gives that, is run no more than now: one of a package may do so later. */
  const runsNot = (file, name, at) => {
    const said = [name, '(', ')'];
    const steps = leadsTo('', file, { ...saidIn(said), said, gives: NONE, waits: NONE, key: '' }, NONE, () => false).flatMap(([by, own]) => ownAt('', by).get(own) || NONE);
    if (steps.length === 0) return MAY;
    const [param] = paramsOf(steps[0].head ?? steps[0].key)[at] ?? NONE;
    const using = steps.filter((step) => !opens(step, NONE) && step.said.includes(param));
    const calls = using.filter(({ said: tokens }) => tokens.some((token, index) => token === param && tokens[index + 1] === '('));
    return using.length === 0 ? SURE : calls.some((step) => step.waits.every((text) => text === steps[0].head || kindOf(text) === NOT)) ? NOT : MAY;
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
      const called = walk('', file, [{ ...saidIn(tokens), said: tokens, gives: NONE, waits: NONE, key: text }]).filter(({ far }) => !far);
      if (called.some(({ step }) => endsTest(step.said))) return SURE;
      const isGiven = (by) => (name) => ownAt('', by).has(name) || takesAt('', by).has(name);
      return Math.max(skipsBy(tokens, isGiven(file)), ...called.map((one) => Math.min(MAY, skipsBy(one.step.said, isGiven(one.file)))));
    });
  };
  /** Whether a function by `name` of `file` is given another way further down in it than it was in a state: that is not what it says. */
  const isOver = (state, file, name) => name !== null && name !== '' && held(heldIn(overs, state, file, () => new Map()), name, () => givenOver(...[state, ''].map((each) => ownAt(each, file).get('') || NONE), name));
  /** How surely the entry `now` stands behind something that `was` of a state did not. */
  const behindNew = (now, was, state) => {
    const had = standsBehind(was);
    weigh(load, now.behind.length + 1);
    /** How surely a condition that stood there keeps it so by the values that are given to it now. */
    const turned = ({ text, given }, before) => {
      const others = tokensOf(text).filter((token) => given.get(token)?.join(' ') !== before.given.get(token)?.join(' '));
      return others.length === 0 ? NOT : others.some((name) => asksIn(text).has(name)) ? MAY : OTHER;
    };
    let most = isOver(state, now.file, now.name) ? SURE : NOT;
    for (const each of standsBehind(now).values()) {
      const before = had.get(bare(each.text));
      most = Math.max(most, !before ? hinders(each) : Math.min(hinders(each), each.step !== now.step && isTurned(each, before, state) ? MAY : turned(each, before)));
      if (most === SURE) return SURE;
    }
    const same = now.file === was.file && now.name === was.name;
    const waits = most < MAY && same ? asksFor(now, was, had) : NONE;
    return most < MAY && same && (!noMore(waits, was.step.waits, heldAt(state, now.file), askedIn(now.step, true), true) || isTurned(now, was, state)) ? MAY : most;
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
  const isTurned = (now, was, state) => now.step.waits?.length + askedIn(now.step, true).length > 0 && turnedIn(state, [now.file], [was.step], [now.step]) !== null;

  /** What the tests of a file do in a state: each entry once, since most is what many do by the same helpers, with the tests that do it, `testsOf`, and those that say a text, `by`. */
  const crowdAt = (state, file) => heldIn(crowds, state, file, () => {
    const [testsOf, by] = [new Map(), new Map()];
    for (const one of fileAt(state, file).tests) for (const entry of doneBy({ one, state })) held(testsOf, entry, () => new Set()).add(one);
    for (const entry of testsOf.keys()) for (const said of new Set([...entry.words, entry.full])) held(by, said, () => []).push(entry);
    return { testsOf, by };
  });
  /** The entries of the tests of a file now by each word they say. */
  const wordsAt = (file) => held(worded, file, () => {
    const by = new Map();
    for (const entry of crowdAt('', file).testsOf.keys()) for (const word of new Set([...entry.words, entry.full].flatMap((said) => said.split(' ')))) held(by, word, () => []).push(entry);
    return by;
  });
  /** Those entries that may say `form` of a step: they have the word of it that the fewest have. */
  const sayingIn = (file, form) => {
    const by = wordsAt(file);
    return form.split(' ').map((word) => by.get(word) || NONE).reduce((least, some) => (some.length < least.length ? some : least));
  };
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
  /** How surely each test of `file` that says `was` of a state now does it no more. One that is not told of says it nowhere. */
  const toldIn = (file, was, state) => held(held(verdicts, was, () => new Map()), file, () => {
    const [{ testsOf }, told] = [crowdAt('', file), new Map()];
    const some = was.key[0] === '{' ? [...testsOf.keys()] : new Set([...was.words, was.full].flatMap((form) => sayingIn(file, form)));
    weigh(load, some.size ?? some.length);
    for (const now of some) {
      const least = lacks(now, was, state);
      if (least !== null) for (const one of testsOf.get(now)) told.set(one, Math.min(told.get(one) ?? SURE, least));
    }
    return told;
  });
  /** How surely the test `one` of now does `was` of a state no more. Most say it as they did, so those that say just that are asked first. */
  const goneFrom = (one, was, state) => {
    const all = doneBy({ one, state: '' });
    const by = held(exacts, all, () => groupBy(all, ({ key }) => key));
    let least = SURE;
    for (const some of [by.get(was.key) || NONE, all]) {
      weigh(load, some.length);
      for (const now of some) {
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

  /** Whether a test runs now as surely as `one` of a state did. */
  const runsAs = (now, one) => now.state < OFF && (now.state === 0 || one.state !== 0) && standsAt({ one: now, state: '' }).every((each) => one.gates.some((text) => bare(text) === bare(each.text)) || hinders(each) !== SURE);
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
  /** How many tests of its file do `was` of the test `one`: `then`, in its state, and `now`, as surely. */
  const timesOf = (was, { one, state }) => held(held(counts, was, () => new Map()), JSON.stringify([one.state, one.gates]), () => {
    const { by, testsOf } = crowdAt(state, one.file);
    const then = new Set([...was.words, was.full].flatMap((said) => by.get(said) || NONE).flatMap((entry) => [...testsOf.get(entry)]).filter((each) => each.state < OFF));
    return { then: then.size, now: [...toldIn(one.file, was, state)].filter(([each, gone]) => gone < MAY && runsAs(each, one)).length };
  });

  /** What the hooks do that stand in a file with no test, which a runner may be told to run before each. */
  const hooked = () => held(crowds, 'hooked', () => helpers.flatMap((file) => doneIn('', file, (ownAt('', file).get('') || NONE).filter((step) => step.waits.some((text) => HOOK.test(text)))).flatMap((entry) => spread('', entry))));
  /** Whether a test of another file stood in a third one: that moved by itself, and stands for no other test. */
  const stoodAway = ({ one, state }, now) => testsAt(state).some(({ path, file }) => path === now.path && file !== one.file);
  /** Whether `was` of a test is done where nothing shows that it stands for that: in a new test of another file, or in such a hook. */
  const isElsewhere = (was, each) => newBeside(each).some((now) => now.file !== each.one.file && isSaid(now, was) && !stoodAway(each, now) && goneFrom(now, was, each.state) !== SURE) || hooked().some((now) => lacks(now, was, each.state) !== null);

  /**
   * What the test `one` of a state may have lost, each with how surely what stands in its place says it no more, `gone`, and `sure`, which tells that with
   * what the other tests of its file do. A condition of a helper that asks it of another value is what the call of that says, which is lost itself.
   */
  const lostBy = (each) => {
    const { some, many } = placeOf(each);
    const isGone = (was) => {
      const gone = Math.min(SURE, ...some.map((now) => goneFrom(now, was, each.state)));
      return gone === SURE ? Math.min(SURE, ...some.map((now) => mayDo(now, was, each))) : gone;
    };
    const most = ({ step: { gives = NONE, said = NONE } }) => (SLIGHT.test([...gives, ...(gives.length > 0 ? ['='] : NONE), ...said].join(' ')) ? MAY : SURE);
    return doneBy(each).filter(tells).map((was) => ({ was, gone: Math.min(most(was), isGone(was)) })).map(({ was, gone }) => ({ was, gone: gone !== OTHER ? gone : was.name === null ? MAY : NOT })).filter(({ gone }) => gone !== NOT || many)
      .map((lost) => {
        let isAway = null;
        const away = () => (isAway ??= isElsewhere(lost.was, each));
        return { ...lost, sure: () => {
          const { then, now: still } = timesOf(lost.was, each);
          if (still === 0) return lost.gone === MAY || away() ? MAY : SURE;
          // Another test that says it as well by now does not stand in the place of this one.
          if (still >= then) return some.length > 0 && lost.was.name === null && lost.gone === SURE ? MAY : NOT;
          return some.length === 0 ? NOT : lost.was.name === null ? lost.gone || SURE : MAY;
        }, fewer: () => { const { then, now: still } = timesOf(lost.was, each); return some.length === 0 && lost.was.name === null && still < then && !away(); } };
      });
  };
  /**
   * Whether what stands at `found` under a skip tells nothing of the lost entry `was` of a helper: it is that same step of it, and the tests in the
   * place of the one that lost it do that as well, behind something new there that `found` stands behind too, by the same values.
   */
  const isBehindSame = (each, was, found) => was.name !== null && found.file === was.file && found.name === was.name && placeOf(each).some.some((one) => doneBy({ one, state: '' }).some((now) => {
    if (now.file !== was.file || now.name !== was.name || now.step.key !== found.step.key) return false;
    const [had, stands] = [was, found].map(standsBehind);
    const heads = [...standsBehind(now).values()].filter((head) => !had.has(bare(head.text)) && hinders(head) !== NOT);
    return heads.length > 0 && heads.every(({ text, given }) => stands.has(bare(text)) && tokensOf(text).every((token) => given.get(token)?.join(' ') === stands.get(bare(text)).given.get(token)?.join(' ')));
  }));
  return { hinders, isBehindSame, lostBy, placeOf };
}

module.exports = { lostOver, placeIn, tells };
