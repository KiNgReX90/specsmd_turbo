'use strict';

/**
 * What an item says in code that may not run (run-test-went.cjs): each test under a skip or behind what it did not stand behind, what
 * in a running test waits for something, each function those name, and each file the item changed or those take something of, over one
 * file more, that has a word with them. A call a running test makes in the very same words is no part of it, nor is what stood in the
 * same place before the item.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { callsIn, signsOf } = require('./run-test-signs.cjs');
const { held, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');

const [ALL, NOT] = [() => true, () => false];

/** What a run of steps says: `names`, those a step may be told by, each with where it stands, `fresh`, those that the item put there, and `texts`, each step. Its indexes are made once all is said. */
class Said {
  constructor() { Object.assign(this, { names: new Map(), fresh: new Map(), texts: [], words: null, signs: null, calls: null }); }

  /** Adds what a step says that stands at `place`, `stood` telling of a name whether it was said there before the item, but the calls that `made` tells of by their text, and no name by itself unless `named` is set. */
  add(step, place, stood, made = NOT, named = true) {
    const { calls, names, key, full = key } = step;
    for (const name of !named ? [] : [...calls.filter(({ text }) => text === null || !made(text)).map((call) => call.name), ...names]) {
      held(this.names, name, () => place);
      if (!stood(name)) held(this.fresh, name, () => place);
    }
    // `function pays(card)` pays nothing.
    if (!opens({ key }, [])) this.texts.push({ text: ` ${key} ; ${full} `, place, step, stood, made });
  }

  /** Its steps that say `sign` (run-test-signs.cjs). */
  signed(sign) {
    if (this.signs === null) {
      this.signs = new Map();
      for (const said of this.texts) for (const each of signsOf(said.step)) held(this.signs, each, () => []).push(said);
    }
    return this.signs.get(sign) || [];
  }

  /** What its steps call, by the `file` and the `name` of that, each with its `calls`: the one that is `said` and the `words` of the call. */
  called() {
    if (this.calls === null) {
      const by = new Map();
      for (const said of this.texts) {
        const { file } = said.place;
        for (const { name, words } of callsIn(said.step)) held(by, `${file}\n${name}`, () => ({ name, file, calls: [] })).calls.push({ said, words });
      }
      this.calls = [...by.values()];
    }
    return this.calls;
  }

  /** The first of its steps that says `text` in its very words: only what has the rarest word of that is read for it. */
  worded(text) {
    if (this.words === null) {
      this.words = new Map();
      for (const said of this.texts) for (const word of new Set(said.text.split(' '))) held(this.words, word, () => []).push(said);
    }
    const by = text.split(' ').map((word) => this.words.get(word) || []);
    return by.reduce((least, some) => (some.length < least.length ? some : least)).find((said) => said.text.includes(` ${text} `));
  }
}

/** What is said there, in `parts`, the first of which is asked first. */
class Muted {
  constructor() { this.parts = [new Said()]; }

  add(...said) { this.parts[this.parts.length - 1].add(...said); }

  /** Adds what is `said` as a whole, which others may hold as well. */
  join(said) { this.parts.push(said, new Said()); }

  /** Where one of `names` stands, of those that the item put there where `fresh` is set, or null. */
  whereNamed(names, fresh) {
    for (const name of names) {
      const part = this.parts.find((each) => (fresh ? each.fresh : each.names).has(name));
      if (part) return (fresh ? part.fresh : part.names).get(name);
    }
    return null;
  }

  /** Where the first of its steps stands that `tells`, asked of those that say one of the `signs` of a lost step, or that `hands` gives of what they call, or null. */
  whereSaid(signs, tells, hands) {
    const some = new Set(signs.flatMap((sign) => this.parts.flatMap((part) => part.signed(sign))));
    const found = [...some].find(tells);
    if (found || signs.length === 0) return found?.place ?? null;
    for (const part of this.parts) {
      for (const each of part.called()) {
        const said = hands(each);
        if (said) return said.place;
      }
    }
    return null;
  }

  /** Where one of `texts`, a step in its very words, stands, or null. */
  whereIs(texts) {
    for (const each of texts) {
      for (const part of this.parts) {
        const found = part.worded(each);
        if (found) return found.place;
      }
    }
    return null;
  }
}

const counts = new WeakMap();
/** How often the steps `says` say each word. */
const oftenIn = (says) => held(counts, says, () => {
  const by = new Map();
  for (const said of says) for (const word of wordsOf(said)) by.set(word, (by.get(word) || 0) + 1);
  return by;
});

/**
 * Reads what may not run of the test files `every`, through `states` (run-test-states.cjs). Of a test now `runs` tells whether it does,
 * `looped` whether it does so in a loop over a table as it did, `stood` whether a step of it stood there before the item, `met` whether
 * other items brought a part of a file, and `does` whether a running test of a file surely does what `by` of `saidAt` has under a word.
 * `files` are those the item changed since `from`, and `near` those of them that hold code beside `every`. `kept` holds what one reading
 * leaves for the next, of files that say the same in each. Gives `muted`, and `waiting`, what waits in running tests.
 */
function mutedIn({ sayingAt, fileAt, filesBy }, { every, files, from, near }, { runs, looped, stood, does, met }, kept = new Map()) {
  const [muted, waiting, words, makers, taken] = [new Muted(), new Map(), new Set(), [], []];
  const placed = (file, { lineOf }) => ({ from: at }) => ({ file, line: lineOf(at) });
  const tell = (some) => { for (const word of some) words.add(word); };

  /** What a file that no test is read of says, and its words. */
  const sayOf = (file) => held(kept, `all ${file}`, () => {
    const saying = sayingAt('', file);
    const [place, said] = [placed(file, saying), new Said()];
    // A name that the file says no more often than it did stood there.
    const then = files.includes(file) ? sayingAt(from, file).says() : null;
    const before = then === null ? ALL : (name) => oftenIn(saying.says()).get(name) <= oftenIn(then).get(name);
    for (const each of saying.says()) said.add(each, place(each), before);
    return { said, words: new Set(saying.says().flatMap(wordsOf)) };
  });
  /** Adds what the code that says `words` may reach: what the test files make, `makers`, those they take something of, `taken`, and those the item changed. */
  const reach = () => {
    const add = (said, place, before) => {
      muted.add(said, place, before);
      tell(wordsOf(said));
    };
    const [reached, open, beside] = [new Set(), new Set(makers), new Set(near)];
    const enter = (file, far) => {
      if (reached.has(file)) return;
      reached.add(file);
      muted.join(sayOf(file).said);
      tell(sayOf(file).words);
      // One file more, and no further.
      if (!far) taken.push(...sayingAt('', file).takes().map((each) => ({ ...each, by: file, far: true })));
    };
    for (let size = -1; size !== words.size + reached.size + taken.length;) {
      size = words.size + reached.size + taken.length;
      for (const each of open) if (each.part.names.some((name) => words.has(name)) && open.delete(each)) saidBy(each.read, each.part).forEach((said) => add(said, each.place(said), each.before));
      for (const { locals, aliases, spec, by, far, place } of [...taken]) {
        for (const [local, own] of aliases) if (words.has(local)) add({ calls: [], names: [own], key: own }, place ?? { file: by, line: 1 }, NOT);
        const used = locals.length === 0 || locals.some((local) => words.has(local));
        for (const file of filesBy(spec, by)) if (used) enter(file, far); else beside.add(file);
      }
      for (const file of beside) if (sayingAt('', file).words.some((word) => words.has(word))) enter(file, false);
    }
  };

  /** What the test file `file` says in code that may not run, `said`, with its `words`, the `makers` in it and what it takes of others, `taken`. */
  const readOf = (file) => {
    const { read, tests, parts } = fileAt('', file);
    const [place, then] = [placed(file, read), fileAt(from, file)];
    const own = { said: new Said(), words: new Set(), makers: [], taken: [] };
    const name = (said) => {
      for (const word of wordsOf(said)) own.words.add(word);
      // `await import('./helpers')`
      for (const token of said.tokens) if (/^'(?:\.{1,2}|[@~#]\w*)\//.test(token)) own.taken.push({ spec: token.slice(1, -1), locals: [], aliases: [], by: file });
    };
    if (!read.whole) for (const said of sayingAt('', file).says()) own.said.add(said, place(said), NOT);
    for (const one of tests) {
      const on = runs(one);
      for (const step of on ? stepsOf(one) : [one.head, ...stepsOf(one)]) {
        const before = stood(one, step, on);
        if (before && one.state === 0) continue;
        name(step);
        if (on && step.sure) held(waiting, step.waits.join('\n'), () => ({ waits: step.waits, said: new Muted() })).said.add(step, place(step), before ? ALL : NOT);
        else if (!before) own.said.add(step, place(step), NOT, (text) => does(file, 'texts', text), !looped(one));
      }
    }
    for (const part of parts) {
      if (part.taken) own.taken.push({ ...part.taken, by: file, place: place(part) });
      else if (part.names.length > 0 && (then.keys.has(part.key) || part.names.some((each) => does(file, 'names', each)))) own.makers.push({ part, read, place, before: then.keys.has(part.key) ? ALL : NOT });
      else if (!then.keys.has(part.key)) {
        const before = met(file, part) ? ALL : NOT;
        for (const said of saidBy(read, part)) {
          name(said);
          own.said.add(said, place(said), before);
        }
      }
    }
    return own;
  };

  for (const file of every) {
    const { tests } = fileAt('', file);
    // What a file says of which no test runs hangs on nothing else.
    const own = tests.some(runs) ? readOf(file) : held(kept, `${file}\n${tests.map((one) => Number(looped(one))).join('')}`, () => readOf(file));
    muted.join(own.said);
    tell(own.words);
    makers.push(...own.makers);
    taken.push(...own.taken);
  }
  reach();
  return { muted, waiting: [...waiting.values()] };
}

module.exports = { mutedIn };
