'use strict';

/**
 * What an item says in code that may not run (run-test-went.cjs): each test under a skip or behind what it did not stand behind, what
 * in a running test waits for something, each function those name, and each file the item changed or those take something of, over one
 * file more, that has a word with them. A call a running test makes in the very same words is no part of it, nor is what stood in the
 * same place before the item.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { signsOf } = require('./run-test-signs.cjs');
const { held, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');

const [ALL, NOT] = [() => true, () => false];

/** What is said there: `names`, those a step may be told by, each with where it stands, `fresh`, those that the item put there, and `texts`, each step. */
class Muted {
  constructor() { Object.assign(this, { names: new Map(), fresh: new Map(), texts: [], words: null, signs: null }); }

  /** Adds what a step says that stands at `place`, `stood` telling of a name whether it was said there before the item, but the calls that `made` tells of by their text. */
  add(step, place, stood, made = NOT) {
    const { calls, names, key, full = key } = step;
    for (const name of [...calls.filter(({ text }) => text === null || !made(text)).map((call) => call.name), ...names]) {
      held(this.names, name, () => place);
      if (!stood(name)) held(this.fresh, name, () => place);
    }
    // `function pays(card)` pays nothing.
    if (!opens({ key }, [])) this.texts.push({ text: ` ${key} ; ${full} `, place, step, stood, made });
  }

  /** Where the first of its steps stands that `tells`, asked of those that say one of the `signs` (run-test-signs.cjs) of a lost step, or null. */
  whereSaid(signs, tells) {
    if (this.signs === null) {
      this.signs = new Map();
      for (const said of this.texts) for (const sign of signsOf(said.step)) held(this.signs, sign, () => []).push(said);
    }
    const some = new Set(signs.flatMap((sign) => this.signs.get(sign) || []));
    return [...some].find(tells)?.place ?? null;
  }

  /** Where one of `texts`, a step in its very words, stands, or null, once all is said: only what has its rarest word is read for it. */
  whereIs(texts) {
    if (this.words === null) {
      this.words = new Map();
      for (const said of this.texts) for (const word of new Set(said.text.split(' '))) held(this.words, word, () => []).push(said);
    }
    for (const each of texts) {
      const by = each.split(' ').map((word) => this.words.get(word) || []);
      const found = by.reduce((least, some) => (some.length < least.length ? some : least)).find(({ text }) => text.includes(` ${each} `));
      if (found) return found.place;
    }
    return null;
  }
}

/**
 * Reads what may not run of the test files `every`, through `states` (run-test-states.cjs). Of a test now `runs` tells whether it does,
 * `stood` whether a step of it stood there before the item, and `does` whether a running test of a file surely does what `by` of
 * `saidAt` has under a word. `files` are those the item changed since `from`, and `near` those of them that hold code beside `every`. Gives `muted`, and `waiting`, what waits in running tests.
 */
function mutedIn({ sayingAt, fileAt, filesBy }, { every, files, from, near }, { runs, stood, does }) {
  const [muted, waiting, words, makers, taken] = [new Muted(), new Map(), new Set(), [], []];
  const placed = (file, { lineOf }) => ({ from: at }) => ({ file, line: lineOf(at) });

  /** Adds what the code that says `words` may reach: what the test files make, `makers`, those they take something of, `taken`, and those the item changed. */
  const reach = () => {
    const add = (said, place, before) => {
      muted.add(said, place, before);
      for (const word of wordsOf(said)) words.add(word);
    };
    const [reached, open, beside] = [new Set(), new Set(makers), new Set(near)];
    const enter = (file, far) => {
      if (reached.has(file)) return;
      reached.add(file);
      const saying = sayingAt('', file);
      const place = placed(file, saying);
      // A name that the file says no more often than it did stood there.
      const then = files.includes(file) ? sayingAt(from, file).says() : null;
      const often = (said) => { const counts = new Map(); for (const word of said.flatMap(wordsOf)) counts.set(word, (counts.get(word) || 0) + 1); return counts; };
      const [was, is] = then ? [then, saying.says()].map(often) : [];
      for (const said of saying.says()) add(said, place(said), then === null ? ALL : (name) => is.get(name) <= was.get(name));
      // One file more, and no further.
      if (!far) taken.push(...saying.takes().map((each) => ({ ...each, by: file, far: true })));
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

  for (const file of every) {
    const { read, tests, parts } = fileAt('', file);
    const place = placed(file, read);
    const name = (said) => {
      for (const word of wordsOf(said)) words.add(word);
      // `await import('./helpers')`
      for (const token of said.tokens) if (/^'(?:\.{1,2}|[@~#]\w*)\//.test(token)) taken.push({ spec: token.slice(1, -1), locals: [], aliases: [], by: file });
    };
    if (!read.whole) for (const said of sayingAt('', file).says()) muted.add(said, place(said), NOT);
    for (const one of tests) {
      const on = runs(one);
      for (const step of on ? stepsOf(one) : [one.head, ...stepsOf(one)]) {
        const before = stood(one, step, on);
        if (before && one.state === 0) continue;
        name(step);
        if (on && step.sure) held(waiting, step.waits.join('\n'), () => ({ waits: step.waits, said: new Muted() })).said.add(step, place(step), before ? ALL : NOT);
        else if (!before) muted.add(step, place(step), NOT, (text) => does(file, 'texts', text));
      }
    }
    const then = fileAt(from, file);
    for (const part of parts) {
      if (part.taken) taken.push({ ...part.taken, by: file, place: place(part) });
      else if (part.names.length > 0 && (then.keys.has(part.key) || part.names.some((each) => does(file, 'names', each)))) makers.push({ part, read, place, before: then.keys.has(part.key) ? ALL : NOT });
      else if (!then.keys.has(part.key)) {
        for (const said of saidBy(read, part)) {
          name(said);
          muted.add(said, place(said), NOT);
        }
      }
    }
  }
  reach();
  return { muted, waiting: [...waiting.values()] };
}

module.exports = { mutedIn };
