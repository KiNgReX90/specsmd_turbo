'use strict';

/**
 * Whether a step that stands under a skip may be one that a test lost, though it says it otherwise (run-test-under.cjs). A name that many tests
 * drive tells of a step there only with a text like what that said and no running test hands to it, or with a name that no running test gives it,
 * which may stand for that: all else that is said by it is what each test drives, the words of a check and of a role with it.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { LITERAL, labels, namesOf } = require('./run-test-followed.cjs');
const { meanOf } = require('./run-test-signs.cjs');
const { held, wordsOf } = require('./run-test-states.cjs');
const { NAME, WORD, looksIn, pairsOf } = require('./run-test-tokens.cjs');

const NONE = [];
const [handed, texted] = [new WeakMap(), new WeakMap()];
/** The names that a step says and that have no one value in its test. */
const openIn = (step) => {
  const [tokens, said] = [meanOf(step), new Set(step.said)];
  const looks = looksIn(tokens, pairsOf(tokens));
  return [...new Set(tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && !looks.has(at) && !labels(tokens, at) && said.has(token)))];
};
/** The names that a step hands to a call, and not what it calls or calls that on: `desk.row(one).first()` hands on `one`. */
const handsIn = (step) => held(handed, step, () => {
  const tokens = meanOf(step);
  const [pairs, inner] = [pairsOf(tokens), new Set()];
  const looks = looksIn(tokens, pairs);
  for (const [at, to] of pairs) if (to > at && !(tokens[at] === '(' && looks.has(at - 1))) for (let each = at + 1; each < to; each += 1) inner.add(each);
  return new Set(tokens.filter((token, at) => inner.has(at) || !(tokens[at + 1] === '.' || (tokens[at + 1] === '(' && tokens[at - 1] === '.'))));
});
/** The tokens of a step with each text that is written in parts, `'Sa' + 've'`, as one. */
const joined = (tokens) => {
  const found = [];
  tokens.forEach((token, at) => {
    const last = found.length - 1;
    if (/^'/.test(token) && tokens[at - 1] === '+' && /^'/.test(found[last - 1] || '')) found.splice(last - 1, 2, `${found[last - 1].slice(0, -1)}${token.slice(1)}`); else found.push(token);
  });
  return found;
};
/** The texts and numbers of a step, also by what its names mean. */
const textsIn = (step) => held(texted, step, () => [...new Set([step.said || NONE, meanOf(step)].flatMap((tokens) => [...tokens, ...joined(tokens)].filter((token) => /^(?:['`\d]|\/.)/.test(token))))]);
/** A word that stands in most texts, and a value that most checks have. */
const [FILLER, COMMON] = [/^(?:the|and|for|der|die|das|und|les|des|los|las|una)$/, /^(?:[01]|'')$/];
/** What a text says beside the holes in it, `all` its words and numbers, and those that tell it from another, `own`: none is short, or stands in most, where it has another. */
const spokenIn = (text) => {
  const all = text.toLowerCase().replace(/\$\{[^{}]*\}/g, ' ').match(/\p{L}+|\p{N}+/gu) || NONE;
  const own = all.filter((word) => /^(?:\p{L}{3,}|\p{N}+)$/u.test(word) && !FILLER.test(word) && !COMMON.test(word));
  return { all, own: own.length > 0 ? own : all };
};
/** A pattern that may take very long to ask: a group that is said more than once, `(a+)+`, what it found before, or many parts of any length. */
const SLOW = (body) => /\)(?:[*+]|\{\d)/.test(body) || /\\[1-9k]/.test(body) || (body.match(/[*+]|\{\d+,/g) || NONE).length > 3;
/** Whether a pattern finds a text, whatever its flags say of the case: the runner may ask it so. One that cannot be asked may find it. */
const finds = (pattern, text) => {
  if (!/^\/.+\/$/.test(pattern) || !/^['`]/.test(text)) return false;
  const body = pattern.slice(1, -1);
  if (SLOW(body)) return true;
  try {
    return new RegExp(body, 'iu').test(text.slice(1, -1));
  } catch (error) {
    try { return new RegExp(body, 'i').test(text.slice(1, -1)); } catch (other) { return true; }
  }
};
/**
 * Whether the text `there` under a skip may be of the step that said `lost`: it is a pattern that finds it, one says what tells the other, or is worked out,
 * or both say a word that is none of the `common` ones. The one there may say only how a word of the other begins, `/^Hot/`.
 */
function isLike(lost, there, common) {
  const [mine, theirs] = [lost, there].map(spokenIn);
  const within = (some, all, text, begins) => (some.length > 0 ? some.every((word) => all.some((each) => each === word || (begins && /^\p{L}{3,}$/u.test(word) && each.startsWith(word)))) : text.includes('${') || lost === there);
  return finds(there, lost) || within(mine.own, theirs.all, lost, false) || within(theirs.own, mine.all, there, true) || mine.own.some((word) => !common.has(word) && theirs.own.includes(word));
}

/** Tells it by what the running tests drive: `sayers` gives the steps they surely do by a name, `shared` tells whether more than one calls it as often as it did, and `apart` which signs none of them says with such a name. */
function mayOver({ shared, apart, sayers }) {
  const [drives, frees, hidden] = [new Map(), new WeakMap(), new WeakMap()];
  /** The texts that the running tests surely hand to the call `name`, and the words in those. */
  const drivenBy = (name) => held(drives, name, () => {
    const texts = new Set(sayers(name).flatMap(textsIn));
    return { texts, words: new Set([...texts].flatMap((text) => spokenIn(text).own)) };
  });
  /** Whether what stands under the skip hands on a name that shows no value and that no running test gives such a call. */
  const isFree = (each) => held(frees, each, () => apart(each.step, each.open.filter((open) => handsIn(each.step).has(open)), shared).length > 0);
  /**
   * Gives whether a step under the skip that says `name`, a call which many tests drive, may be the lost `step`: by a text like one of that which no
   * running test hands to the call, or like each where those hand it all of them, or by a name that none of those gives it, as `reverse` in what works a text out.
   */
  const mayBe = (step, name) => {
    const [mine, { texts, words }] = [textsIn(step), drivenBy(name)];
    const own = mine.filter((text) => !texts.has(text) && !COMMON.test(text));
    const like = (some) => (text) => some.some((other) => isLike(text, other, words));
    return (each) => isFree(each)
      || (own.length > 0 ? own.some(like(textsIn(each.step).filter((text) => !texts.has(text)))) : mine.every(like(textsIn(each.step))));
  };
  /** The names whose values do not show that a step under the skip says and no running test does beside a name of it: no field is one. */
  const hiddenBy = (each) => held(hidden, each, () => {
    const known = (name) => held(drives, `with ${name}`, () => new Set(sayers(name).flatMap((one) => namesOf(meanOf(one)))));
    return each.hides.filter((name) => !wordsOf(each.step).some((word) => known(word).has(name)));
  });
  return { mayBe, hiddenBy };
}

/** Whether two steps each show a value and none that is the same: `clicks('Ask')` was no `clicks('Send')`. A text with a hole in it shows none. */
const isAnother = (step, other) => {
  const [one, two] = [step, other].map((each) => (each ? meanOf(each) : NONE).filter((token) => LITERAL.test(token) && !token.includes('${')).map((token) => token.replace(/^["'`]|["'`]$/g, '')));
  return one.length > 0 && two.length > 0 && !two.some((value) => one.includes(value));
};

module.exports = { handsIn, isAnother, joined, mayOver, openIn };
